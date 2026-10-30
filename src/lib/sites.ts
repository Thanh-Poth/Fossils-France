import type { Occurrence, Reliability, Site, SiteType, SourceId, SourceRef } from './types.ts';
import { distanceMeters } from './geo.ts';

export const SITE_TYPE_LABELS: Record<SiteType, string> = {
  occurrence: 'Fossiles signalés (PBDB / GBIF)',
  paleo: 'Site paléontologique (OSM)',
  carriere: 'Carrière en activité',
  carriere_abandonnee: 'Ancienne carrière',
  falaise: 'Falaise',
  affleurement: 'Affleurement géologique',
  inpg: 'Patrimoine géologique (INPG)',
};

export const SITE_TYPES = Object.keys(SITE_TYPE_LABELS) as SiteType[];

export const SOURCE_LABELS: Record<SourceId, string> = {
  pbdb: 'Paleobiology Database',
  gbif: 'GBIF',
  osm: 'OpenStreetMap',
  inpg: 'Inventaire du patrimoine géologique (PatriNat)',
};

/** Préfixes d'URL : seuls les identifiants sont publiés, l'URL est reconstruite à l'affichage. */
export const REF_URL_PREFIX: Record<SourceId, string> = {
  pbdb: 'https://paleobiodb.org/classic/basicCollectionSearch?collection_no=',
  gbif: 'https://www.gbif.org/occurrence/',
  osm: 'https://www.openstreetmap.org/',
  inpg: '',
};

export function compactRefUrl(source: SourceId, url = ''): string {
  const prefix = REF_URL_PREFIX[source];
  return prefix && url.startsWith(prefix) ? url.slice(prefix.length) : url;
}

export function expandRefUrl(source: SourceId, id = ''): string {
  return !id || /^https?:/.test(id) ? id : REF_URL_PREFIX[source] + id;
}

export const RELIABILITY_RANK: Record<Reliability, number> = { haute: 3, moyenne: 2, faible: 1 };

/** Nom binomial sans auteur ni date : « Nucleolites clunicularis Lamarck, 1816 » → « Nucleolites clunicularis ». */
export function binomial(name: string): string {
  const [genus, epithet] = name.trim().split(/\s+/);
  if (!genus) return '';
  return epithet && /^[a-z]/.test(epithet) ? `${genus} ${epithet}` : genus;
}

/** Nombre de décimales significatives d'une coordonnée. */
export function decimals(x: number): number {
  const s = String(x);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

/** Fiabilité de la localisation PBDB d'après l'échelle géographique et la précision déclarées. */
export function pbdbReliability(geogscale = '', precision = '', basis = ''): Reliability {
  const scale = geogscale.toLowerCase();
  let r: Reliability;
  if (['hand sample', 'outcrop', 'local area'].includes(scale)) r = 'haute';
  else if (scale === 'small collection') r = 'moyenne';
  else r = 'faible';
  if (basis.includes('political unit') && r === 'haute') r = 'moyenne';
  if ((precision === 'degrees' || precision === '1') && r !== 'faible') r = 'faible';
  return r;
}

/** Fiabilité GBIF d'après l'incertitude déclarée, sinon d'après le nombre de décimales. */
export function gbifReliability(uncertaintyMeters: number | undefined, lat: number, lon: number): Reliability {
  if (uncertaintyMeters !== undefined && uncertaintyMeters > 0) {
    if (uncertaintyMeters <= 1000) return 'haute';
    if (uncertaintyMeters <= 10000) return 'moyenne';
    return 'faible';
  }
  // Sans incertitude déclarée, des coordonnées tronquées (< 2 décimales ≈ 1 km) trahissent une position vague.
  return Math.min(decimals(lat), decimals(lon)) >= 2 ? 'moyenne' : 'faible';
}

interface Group {
  key: string;
  occs: Occurrence[];
  lat: number;
  lon: number;
}

function mostFrequent(values: string[]): string[] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
}

/**
 * Regroupe les occurrences en sites :
 * 1. suppression des doublons (même source, même identifiant) ;
 * 2. regroupement par collection PBDB ou par coordonnées arrondies (~100 m) ;
 * 3. fusion des groupes, toutes sources confondues, distants de moins de `mergeMeters`.
 */
export function aggregateOccurrences(occurrences: Occurrence[], mergeMeters = 250): Site[] {
  const seen = new Set<string>();
  const groups = new Map<string, Group>();
  for (const o of occurrences) {
    const uid = `${o.source}:${o.id}`;
    if (seen.has(uid)) continue;
    seen.add(uid);
    const key = o.groupKey ? `${o.source}:${o.groupKey}` : `${o.source}:${o.lat.toFixed(3)}:${o.lon.toFixed(3)}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, occs: [], lat: o.lat, lon: o.lon };
      groups.set(key, g);
    }
    g.occs.push(o);
  }

  // Fusion spatiale via une grille dont la maille vaut la distance de fusion.
  const cellDeg = mergeMeters / 111000;
  const grid = new Map<string, Group[][]>();
  const clusters: Group[][] = [];
  const sorted = [...groups.values()].sort((a, b) => b.occs.length - a.occs.length || a.key.localeCompare(b.key));
  for (const g of sorted) {
    const cx = Math.floor(g.lon / cellDeg);
    const cy = Math.floor(g.lat / cellDeg);
    let target: Group[] | undefined;
    for (let dx = -1; dx <= 1 && !target; dx++) {
      for (let dy = -1; dy <= 1 && !target; dy++) {
        for (const c of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (distanceMeters(c[0].lat, c[0].lon, g.lat, g.lon) <= mergeMeters) {
            target = c;
            break;
          }
        }
      }
    }
    if (target) {
      target.push(g);
    } else {
      const cluster = [g];
      clusters.push(cluster);
      const k = `${cx}:${cy}`;
      grid.set(k, [...(grid.get(k) ?? []), cluster]);
    }
  }

  return clusters.map((cluster) => {
    const occs = cluster.flatMap((g) => g.occs);
    const head = cluster[0];
    const sources = [...new Set(occs.map((o) => o.source))].sort() as SourceId[];
    const refs: SourceRef[] = [];
    const refUrls = new Set<string>();
    for (const o of occs) {
      if (refUrls.has(o.url)) continue;
      if (refs.filter((r) => r.source === o.source).length >= 5) continue;
      refUrls.add(o.url);
      refs.push({ source: o.source, label: o.locality || o.taxon, url: o.url, license: o.license });
    }
    const maxs = occs.map((o) => o.maxMa).filter((x): x is number => x !== undefined);
    const mins = occs.map((o) => o.minMa).filter((x): x is number => x !== undefined);
    const best = occs.reduce<Reliability>(
      (acc, o) => (RELIABILITY_RANK[o.reliability] > RELIABILITY_RANK[acc] ? o.reliability : acc),
      'faible',
    );
    return {
      id: `occ-${head.key.replace(/[^a-z0-9]+/gi, '-')}`,
      type: 'occurrence' as const,
      lat: head.lat,
      lon: head.lon,
      name: mostFrequent(occs.map((o) => o.locality))[0] ?? '',
      fossils: [...new Set(occs.map((o) => o.fossil))].sort(),
      taxa: mostFrequent(occs.map((o) => o.taxon)).slice(0, 12),
      occurrences: occs.length,
      reliability: best,
      refs,
      sources,
      maxMa: maxs.length ? Math.max(...maxs) : undefined,
      minMa: mins.length ? Math.min(...mins) : undefined,
      interval: mostFrequent(occs.map((o) => o.interval ?? '')).slice(0, 2).join(', ') || undefined,
    };
  });
}

/** Type de site d'après les attributs OpenStreetMap. */
export function osmSiteType(tags: Record<string, string>): SiteType | null {
  if (tags.geological === 'palaeontological_site') return 'paleo';
  if (tags.geological === 'outcrop') return 'affleurement';
  if (tags.natural === 'cliff') return 'falaise';
  const disused =
    tags['disused:landuse'] === 'quarry' ||
    tags['abandoned:landuse'] === 'quarry' ||
    tags.historic === 'quarry' ||
    tags.disused === 'yes' ||
    tags.abandoned === 'yes';
  if (disused) return 'carriere_abandonnee';
  if (tags.landuse === 'quarry') return 'carriere';
  return null;
}

/** Conseil d'accès affiché dans le panneau. */
export function accessibilityOf(site: Pick<Site, 'type' | 'protectedArea'> & { osmAccess?: string }): string {
  if (site.protectedArea) return `Zone protégée (${site.protectedArea}) : collecte interdite.`;
  if (site.osmAccess === 'private' || site.osmAccess === 'no')
    return 'Accès privé signalé dans OpenStreetMap : autorisation du propriétaire obligatoire.';
  switch (site.type) {
    case 'carriere':
      return "Carrière en activité : accès interdit sans autorisation écrite de l'exploitant (danger : engins, tirs de mine).";
    case 'carriere_abandonnee':
      return 'Ancienne carrière : souvent sur terrain privé, autorisation du propriétaire nécessaire ; fronts de taille instables.';
    case 'falaise':
      return "Falaise : ne pas stationner au pied (chutes de pierres) ; sur le littoral, vérifier l'horaire des marées.";
    case 'inpg':
      return 'Site inventorié du patrimoine géologique : observer et photographier, sans prélever ni dégrader.';
    default:
      return "Statut du terrain inconnu : vérifier qu'il est public ou obtenir l'accord du propriétaire.";
  }
}
