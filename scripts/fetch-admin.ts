/**
 * Limites administratives (Etalab, Licence Ouverte) :
 * - contours des communes (cache, pour rattacher chaque site à sa commune) ;
 * - départements simplifiés (liste, filtres, fond de carte local) ;
 * - index de recherche des communes (recherche de ville sans service externe).
 */
import { gunzipSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import mapshaper from 'mapshaper';
import { CACHE, OUT, download, fetchJson, log, writeJson, round, type FeatureCollection, ensureDir, isMetroDep } from './lib/util.ts';
import { bboxOfPolygon, mergeBBox, polygonsOf, type BBox } from '../src/lib/geo.ts';

const ETALAB = 'https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/latest/geojson';

async function gunzipTo(gz: string, out: string): Promise<string> {
  await writeFile(out, gunzipSync(await readFile(gz)));
  return out;
}

async function main() {
  await ensureDir(join(CACHE, 'admin'));

  const communesGz = await download(`${ETALAB}/communes-100m.geojson.gz`, join(CACHE, 'admin', 'communes-100m.geojson.gz'));
  await gunzipTo(communesGz, join(CACHE, 'admin', 'communes.geojson'));
  log('communes : contours en cache');

  const depGz = await download(`${ETALAB}/departements-100m.geojson.gz`, join(CACHE, 'admin', 'departements-100m.geojson.gz'));
  const depPath = await gunzipTo(depGz, join(CACHE, 'admin', 'departements.geojson'));
  const out = await mapshaper.applyCommands(
    `-i "${depPath}" -simplify interval=400 keep-shapes -o format=geojson precision=0.001 dep.json`,
  );
  const deps = JSON.parse(out['dep.json'].toString()) as FeatureCollection<{ code: string; nom: string; bbox?: BBox }>;
  deps.features = deps.features.filter((f) => isMetroDep(f.properties.code));
  for (const f of deps.features) {
    let bbox: BBox | null = null;
    for (const p of polygonsOf(f.geometry)) bbox = mergeBBox(bbox, bboxOfPolygon(p));
    f.properties = { code: f.properties.code, nom: f.properties.nom, bbox: bbox!.map((x) => round(x, 3)) as BBox };
  }
  deps.features.sort((a, b) => a.properties.code.localeCompare(b.properties.code));
  const size = await writeJson(join(OUT, 'departements.json'), deps);
  log(`départements : ${deps.features.length} (${(size / 1e3).toFixed(0)} ko)`);

  // Index de recherche : [nom, département, lat, lon, code postal], trié par population.
  type Commune = { nom: string; code: string; codeDepartement: string; codesPostaux?: string[]; population?: number; centre?: { coordinates: [number, number] } };
  const communes = await fetchJson<Commune[]>(
    'https://geo.api.gouv.fr/communes?fields=nom,code,codeDepartement,codesPostaux,population,centre&format=json&geometry=centre',
  );
  const rows = communes
    .filter((c) => c.centre && isMetroDep(c.codeDepartement))
    .sort((a, b) => (b.population ?? 0) - (a.population ?? 0))
    .map((c) => [c.nom, c.codeDepartement, round(c.centre!.coordinates[1], 4), round(c.centre!.coordinates[0], 4), c.codesPostaux?.[0] ?? '']);
  const s2 = await writeJson(join(OUT, 'communes.json'), rows);
  log(`communes (recherche) : ${rows.length} (${(s2 / 1e6).toFixed(1)} Mo)`);
}

await main();
