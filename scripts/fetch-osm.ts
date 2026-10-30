/**
 * OpenStreetMap (ODbL) via l'API Overpass : carrières, falaises, sites paléontologiques et affleurements.
 * Seuls quelques attributs non personnels sont conservés (nom, accès, état).
 */
import { join } from 'node:path';
import { CACHE, cachedJson, fetchJson, log, writeJson, REFRESH } from './lib/util.ts';
import { osmSiteType } from '../src/lib/sites.ts';
import { METRO_BBOX } from '../src/lib/geo.ts';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

/** Attributs OSM conservés : aucun contact, téléphone ou nom de personne. */
const KEEP_TAGS = ['name', 'access', 'landuse', 'disused:landuse', 'abandoned:landuse', 'historic', 'disused', 'abandoned', 'natural', 'geological', 'resource'];

interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface OsmSite {
  id: string;
  lat: number;
  lon: number;
  tags: Record<string, string>;
}

// La requête nationale dépasse les capacités des serveurs publics : on découpe l'emprise
// métropolitaine en tuiles de 2° × 2°, mises en cache une par une (reprise possible).
// Les objets hors de France sont écartés ensuite lors du rattachement aux communes.
const TILE = 2;
const FILTERS = [
  'nwr["landuse"="quarry"]',
  'nwr["disused:landuse"="quarry"]',
  'nwr["abandoned:landuse"="quarry"]',
  'nwr["historic"="quarry"]',
  'nwr["natural"="cliff"]',
  'nwr["geological"]',
];

function tiles(): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  for (let lon = METRO_BBOX[0]; lon < METRO_BBOX[2]; lon += TILE)
    for (let lat = METRO_BBOX[1]; lat < METRO_BBOX[3]; lat += TILE)
      out.push([lat, lon, Math.min(lat + TILE, METRO_BBOX[3]), Math.min(lon + TILE, METRO_BBOX[2])]);
  return out;
}

async function overpass(bbox: [number, number, number, number]): Promise<OsmElement[]> {
  const b = bbox.map((x) => x.toFixed(2)).join(',');
  const query = `[out:json][timeout:300];(${FILTERS.map((f) => `${f}(${b});`).join('')});out center tags;`;
  let lastError: unknown;
  for (const url of ENDPOINTS) {
    try {
      return await fetchJson<{ elements: OsmElement[] }>(url, {
        method: 'POST',
        body: new URLSearchParams({ data: query }).toString(),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        retries: 3,
        timeoutMs: 400_000,
      }).then((r) => r.elements);
    } catch (err) {
      lastError = err;
      log(`  Overpass ${url} indisponible : ${(err as Error).message}`);
    }
  }
  throw lastError;
}

async function main() {
  const byId = new Map<string, OsmSite>();
  const list = tiles();
  for (const [i, t] of list.entries()) {
    const elements = await cachedJson(join(CACHE, 'osm', `tuile-${t.map((x) => x.toFixed(1)).join('_')}.json`), () => overpass(t), REFRESH);
    for (const e of elements) {
      const lat = e.lat ?? e.center?.lat;
      const lon = e.lon ?? e.center?.lon;
      if (lat === undefined || lon === undefined || !e.tags || !osmSiteType(e.tags)) continue;
      const tags: Record<string, string> = {};
      for (const k of KEEP_TAGS) if (e.tags[k]) tags[k] = e.tags[k];
      const id = `${e.type}/${e.id}`;
      byId.set(id, { id, lat, lon, tags });
    }
    log(`OSM tuile ${i + 1}/${list.length} : ${elements.length} objets`);
  }
  const sites = [...byId.values()];
  const counts: Record<string, number> = {};
  for (const s of sites) {
    const t = osmSiteType(s.tags)!;
    counts[t] = (counts[t] ?? 0) + 1;
  }
  log('OSM :', counts);
  await writeJson(join(CACHE, 'osm.json'), sites);
}

await main();
