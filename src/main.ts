import './styles.css';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { $, store } from './ui/dom.ts';
import { buildSidebar } from './ui/sidebar.ts';
import { citySearch } from './ui/search.ts';
import { aboutContent } from './ui/about.ts';
import { fossilSheet, siteDetails, zoneDetails } from './ui/panel.ts';
import { createMap, DETAIL_ZOOM, setBasemap, setFossilColors, setGeoJSON, setLayerVisibility, setMapTheme, setZoneFilter } from './ui/map.ts';
import { loadJson, type DepIndexEntry, type GbifDataset, type Meta, type SitesFile, type SiteProps, type ZoneProps } from './data.ts';
import { parseHash, serializeHash, type AppState } from './lib/hash.ts';
import { siteMatches, zoneFilterExpression, type FilterableSite } from './lib/filters.ts';
import { FOSSIL_BY_ID } from './lib/fossils.ts';
import { accessibilityOf, expandRefUrl } from './lib/sites.ts';
import { bboxIntersects, type BBox } from './lib/geo.ts';

interface DepFeature {
  properties: { code: string; nom: string; bbox: BBox };
}

let state: AppState = parseHash(location.hash);
let map: MapLibreMap;
let sites: Array<{ props: SiteProps; filterable: FilterableSite; coords: [number, number] }> = [];
const siteById = new Map<string, SiteProps>();
let depIndex: DepIndexEntry[] = [];
const depNames = new Map<string, string>();
const depBBox = new Map<string, BBox>();
const loadedZones = new Map<string, GeoJSON.Feature[]>();
let meta: Meta | null = null;
let panelMode: 'sheet' | 'details' | null = null;
let sidebar: ReturnType<typeof buildSidebar>;

// ---------- Thème (clair / sombre), préférence gardée en local ----------
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function resolvedDark(): boolean {
  const pref = store.get('theme');
  return pref ? pref === 'dark' : darkQuery.matches;
}
function applyTheme(): void {
  const dark = resolvedDark();
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (map) setMapTheme(map, dark);
}
applyTheme();
darkQuery.addEventListener('change', applyTheme);
$('#btn-theme').addEventListener('click', () => {
  store.set('theme', resolvedDark() ? 'light' : 'dark');
  applyTheme();
});

// ---------- Panneau latéral droit / bas ----------
const panel = $('#panel');
const panelContent = $('#panel-content');
function showPanel(nodes: Node[], mode: 'sheet' | 'details'): void {
  panelContent.replaceChildren(...nodes);
  panel.hidden = false;
  panelMode = mode;
  panel.scrollTop = 0;
  map?.resize();
}
function closePanel(): void {
  panel.hidden = true;
  panelMode = null;
  map?.resize();
}
$('#panel-close').addEventListener('click', closePanel);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) closePanel();
});

function openSheet(): void {
  const f = FOSSIL_BY_ID[state.fossil];
  const sitesWith = sites.filter((s) => s.props.fo.includes(f.id)).length;
  const zones = meta?.counts.favorable?.[f.id] ?? 0;
  showPanel(fossilSheet(f, { sites: sitesWith, zones }), 'sheet');
  if (window.innerWidth < 900) setSidebar(false);
}
$('#btn-sheet').addEventListener('click', openSheet);

// ---------- Barre latérale (mobile : tiroir) ----------
const sidebarEl = $('#sidebar');
const menuBtn = $('#btn-menu');
function setSidebar(open: boolean): void {
  sidebarEl.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  if (open) sidebarEl.focus();
}
menuBtn.addEventListener('click', () => setSidebar(!sidebarEl.classList.contains('open')));

// ---------- Avertissements ----------
const dlgWarnings = $('#dlg-warnings') as HTMLDialogElement;
$('#btn-warnings').addEventListener('click', () => dlgWarnings.showModal());
dlgWarnings.addEventListener('close', () => store.set('warnings-ack', '1'));
if (!store.get('warnings-ack')) dlgWarnings.showModal();

// ---------- Sources ----------
const dlgAbout = $('#dlg-about') as HTMLDialogElement;
let datasets: GbifDataset[] | null = null;
$('#btn-about').addEventListener('click', async () => {
  datasets ??= await loadJson<GbifDataset[]>('gbif-datasets.json').catch(() => []);
  $('#about-content').replaceChildren(...aboutContent(meta, datasets));
  dlgAbout.showModal();
});

// ---------- Application de l'état ----------
function applySites(): void {
  const fossil = state.fossil;
  const features = sites
    .filter((s) => siteMatches(s.filterable, fossil, state.filters))
    .map((s) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: s.coords },
      properties: { id: s.props.id, ty: s.props.ty, score: s.props.sc[fossil] ?? 0 },
    }));
  const fc = { type: 'FeatureCollection' as const, features };
  setGeoJSON(map, 'sites', fc);
  setGeoJSON(map, 'heat', fc);
}

function update(patch: Partial<AppState>): void {
  const prev = state;
  state = { ...state, ...patch, filters: patch.filters ?? state.filters };
  apply(prev);
}

function apply(prev?: AppState): void {
  setFossilColors(map, state.fossil);
  setZoneFilter(map, zoneFilterExpression(state.fossil, state.filters));
  setLayerVisibility(map, state.hidden, state.heatmap);
  setBasemap(map, state.basemap);
  applySites();
  sidebar.sync();
  history.replaceState(null, '', serializeHash(state, location.hash));
  if (prev && prev.fossil !== state.fossil && panelMode === 'sheet') openSheet();
  if (state.filters.dep && state.filters.dep !== prev?.filters.dep) {
    const b = depBBox.get(state.filters.dep);
    if (b) map.fitBounds([b[0], b[1], b[2], b[3]], { padding: 30 });
  }
}

// ---------- Zones détaillées chargées par département ----------
let zoneLoading = false;
async function loadVisibleZones(): Promise<void> {
  if (zoneLoading || map.getZoom() < DETAIL_ZOOM - 0.5) return;
  const b = map.getBounds();
  const view: BBox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  const todo = depIndex.filter((d) => !loadedZones.has(d.dep) && bboxIntersects(d.bbox, view)).slice(0, 8);
  if (todo.length === 0) return;
  zoneLoading = true;
  $('#loading').hidden = false;
  try {
    const results = await Promise.all(todo.map((d) => loadJson<GeoJSON.FeatureCollection>(`geology/${d.file}`).then((fc) => [d.dep, fc] as const)));
    for (const [dep, fc] of results) loadedZones.set(dep, fc.features);
    setGeoJSON(map, 'zones', { type: 'FeatureCollection', features: [...loadedZones.values()].flat() });
  } finally {
    zoneLoading = false;
    $('#loading').hidden = true;
  }
  void loadVisibleZones();
}

// ---------- Démarrage ----------
async function main(): Promise<void> {
  $('#search').append(citySearch((lon, lat) => map.flyTo({ center: [lon, lat], zoom: 12 })));

  const [siteFc, deps, index, m] = await Promise.all([
    loadJson<SitesFile>('sites.json'),
    loadJson<{ features: DepFeature[] }>('departements.json'),
    loadJson<DepIndexEntry[]>('geology/index.json').catch(() => []),
    loadJson<Meta>('meta.json').catch(() => null),
  ]);
  meta = m;
  depIndex = index;
  for (const d of deps.features) {
    depNames.set(d.properties.code, d.properties.nom);
    depBBox.set(d.properties.code, d.properties.bbox);
  }
  sites = siteFc.features.map((f) => {
    const raw = f.properties;
    const legend = raw.u !== undefined ? siteFc.legends[raw.u] : undefined;
    const p: SiteProps = {
      ...raw,
      refs: raw.refs.map((r) => ({ s: r.s, l: r.l ?? raw.nm, u: expandRefUrl(r.s, r.u), li: r.li })),
      fo: raw.fo ?? [],
      tx: raw.tx ?? [],
      oc: raw.oc ?? 0,
      n: legend?.[0],
      d: legend?.[1],
      acc: accessibilityOf({ type: raw.ty, protectedArea: raw.prot, osmAccess: raw.oa }),
    };
    siteById.set(p.id, p);
    return {
      props: p,
      coords: f.geometry.coordinates,
      filterable: { type: p.ty, dep: p.dep, maxMa: p.b, minMa: p.t, scores: p.sc },
    };
  });

  sidebar = buildSidebar(sidebarEl, {
    getState: () => state,
    update,
    departements: deps.features.map((d) => ({ code: d.properties.code, nom: d.properties.nom })),
    withZones: new Set(index.map((d) => d.dep)),
    openSheet,
  });

  map = await createMap($('#map'), state.basemap, {
    onSite: (id) => {
      const p = siteById.get(id);
      if (p) showPanel(siteDetails(p, state.fossil), 'details');
    },
    onZone: (zone, prot) => {
      const z = zone as ZoneProps | null;
      showPanel(
        zoneDetails(z, prot as { nm: string; ty: string; url?: string; geo?: number } | null, state.fossil, z ? (depNames.get(z.dep) ?? z.dep) : ''),
        'details',
      );
    },
    onBackgroundClick: () => setSidebar(false),
  });
  setMapTheme(map, resolvedDark());
  apply();

  loadJson<GeoJSON.FeatureCollection>('geology/overview.json')
    .then((fc) => setGeoJSON(map, 'overview', fc))
    .catch(() => undefined);
  map.on('moveend', () => void loadVisibleZones());
  void loadVisibleZones();
  $('#loading').hidden = true;

  window.addEventListener('hashchange', () => {
    const next = parseHash(location.hash);
    if (serializeHash(next, '') !== serializeHash(state, '')) {
      const prev = state;
      state = next;
      apply(prev);
    }
  });
}

main().catch((err) => {
  console.error(err);
  const el = $('#loading');
  el.hidden = false;
  el.textContent = "Impossible de charger les données. Ont-elles été préparées (npm run data) ?";
});
