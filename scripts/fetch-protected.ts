/**
 * Espaces protégés (données PatriNat / INPN, Licence Ouverte) servis par le WFS de la
 * Géoplateforme IGN (le site inpn.mnhn.fr était hors service lors de la vérification).
 * Produit public/data/protected.json et le cache des sites de l'Inventaire du patrimoine géologique.
 */
import { join } from 'node:path';
import mapshaper from 'mapshaper';
import { CACHE, OUT, cachedJson, fetchJson, log, writeJson, REFRESH, type Feature, type FeatureCollection } from './lib/util.ts';
import { inMetroBBox, roughCenter } from '../src/lib/geo.ts';

const WFS = 'https://data.geopf.fr/wfs/ows';

interface PatrinatProps {
  nom_site: string;
  id_mnhn: string;
  url_fiche?: string;
  p4_geologi?: string | null;
  territoire?: string | null;
}

/** Couches où la collecte de fossiles est interdite ou soumise à autorisation. */
const LAYERS: Array<{ typeName: string; kind: string; keep?: (p: PatrinatProps) => boolean }> = [
  { typeName: 'patrinat_rnn:rnn', kind: 'Réserve naturelle nationale' },
  { typeName: 'patrinat_rnr:rnr', kind: 'Réserve naturelle régionale' },
  { typeName: 'patrinat_rnc:pnm', kind: 'Réserve naturelle de Corse' },
  { typeName: 'patrinat_apg:apg', kind: 'Arrêté de protection de géotope' },
  { typeName: 'patrinat_ripn:ripn', kind: 'Réserve intégrale de parc national' },
  {
    typeName: 'patrinat_pn2:pn',
    kind: 'Cœur de parc national',
    keep: (p) => !/adh[ée]sion/i.test(p.nom_site),
  },
];

async function wfsAll(typeName: string): Promise<Array<Feature<PatrinatProps>>> {
  const out: Array<Feature<PatrinatProps>> = [];
  const page = 500;
  for (let start = 0; ; start += page) {
    const url =
      `${WFS}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${typeName}` +
      `&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&COUNT=${page}&STARTINDEX=${start}`;
    const fc = await fetchJson<FeatureCollection<PatrinatProps>>(url);
    out.push(...fc.features);
    if (fc.features.length < page) break;
  }
  return out;
}

function isMetro(f: Feature<PatrinatProps>): boolean {
  if (f.properties.territoire && f.properties.territoire !== 'METROP') return false;
  const c = f.geometry ? roughCenter(f.geometry) : null;
  return !!c && inMetroBBox(c[1], c[0]);
}

async function main() {
  const features: Feature[] = [];
  for (const layer of LAYERS) {
    const raw = await cachedJson(join(CACHE, 'protected', `${layer.typeName.replace(':', '_')}.json`), () => wfsAll(layer.typeName), REFRESH);
    const kept = raw.filter((f) => f.geometry && isMetro(f) && (layer.keep?.(f.properties) ?? true));
    for (const f of kept) {
      features.push({
        type: 'Feature',
        properties: {
          nm: f.properties.nom_site,
          ty: layer.kind,
          geo: f.properties.p4_geologi === 'T' || layer.kind.includes('géotope') ? 1 : 0,
          url: f.properties.url_fiche ?? '',
          id: f.properties.id_mnhn,
        },
        geometry: f.geometry,
      });
    }
    log(`${layer.kind} : ${kept.length}`);
  }

  const res = await mapshaper.applyCommands(
    '-i in.json -simplify interval=25 keep-shapes -o format=geojson precision=0.00001 out.json',
    { 'in.json': { type: 'FeatureCollection', features } },
  );
  const fc = JSON.parse(res['out.json'].toString()) as FeatureCollection;
  const size = await writeJson(join(OUT, 'protected.json'), fc);
  log(`zones protégées : ${fc.features.length} (${(size / 1e6).toFixed(2)} Mo)`);

  // Inventaire national du patrimoine géologique → futurs « sites connus ».
  const inpg = await cachedJson(join(CACHE, 'protected', 'patrinat_inpg.json'), () => wfsAll('patrinat_inpg:inpg'), REFRESH);
  const points = inpg
    .filter((f) => f.geometry && isMetro(f))
    .map((f) => {
      const c = roughCenter(f.geometry)!;
      return { id: f.properties.id_mnhn, name: f.properties.nom_site, url: f.properties.url_fiche ?? '', lon: c[0], lat: c[1] };
    });
  await writeJson(join(CACHE, 'inpg.json'), points);
  log(`sites INPG (métropole) : ${points.length}`);
}

await main();
