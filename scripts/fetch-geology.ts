/**
 * Géologie : BD Charm-50 du BRGM (cartes géologiques harmonisées au 1/50 000, Licence Ouverte 2.0).
 * Téléchargement par département depuis le miroir data.cquest.org (l'URL d'origine InfoTerre
 * n'est plus servie en accès direct), puis dissolution par unité de légende, simplification
 * et interprétation de chaque légende (âge, roches, milieu).
 *
 *   node scripts/fetch-geology.ts                 # départements de démonstration
 *   node scripts/fetch-geology.ts --depts=14,76   # liste choisie
 *   node scripts/fetch-geology.ts --depts=all     # toute la France (≈ 3 Go à télécharger)
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import mapshaper from 'mapshaper';
import { CACHE, arg, download, ensureDir, exists, fetchText, log, readJson, writeJson, type FeatureCollection } from './lib/util.ts';
import { PolygonIndex } from './lib/spatial.ts';
import { roughCenter, polygonsOf, type PolygonCoords } from '../src/lib/geo.ts';
import { interpretUnit } from '../src/lib/lithology.ts';

const MIRROR = 'http://data.cquest.org/brgm/bd_charm_50/2019/';

/** Départements de démonstration : terrains et fossiles variés. */
const DEMO_DEPTS = ['04', '12', '14', '17', '33', '34', '37', '42', '46', '49', '60', '62', '64', '71', '76', '95'];

/** Tolérance de simplification (mètres) : compromis entre précision et poids des fichiers. */
const SIMPLIFY_METERS = 120;

interface UnitProps {
  n: string;
  d: string;
  dep: string;
}

function depCode(raw: string): string {
  return raw.length === 3 ? raw.replace(/^0/, '') : raw;
}

async function listArchives(): Promise<Map<string, string>> {
  const html = await fetchText(MIRROR);
  const map = new Map<string, string>();
  for (const m of html.matchAll(/href="(GEO050K_HARM_([0-9AB_]+)\.zip)"/g)) {
    for (const code of m[2].split('_')) map.set(depCode(code), m[1]);
  }
  return map;
}

async function extractPolygons(zipPath: string, dir: string): Promise<string> {
  await ensureDir(dir);
  const files = unzipSync(new Uint8Array(await readFile(zipPath)), {
    filter: (f) => /_S_FGEOL_2154\.(shp|shx|dbf|prj|cpg)$/i.test(f.name),
  });
  let shp = '';
  for (const [name, data] of Object.entries(files)) {
    const base = name.split('/').pop()!;
    await writeFile(join(dir, base), data);
    if (base.toLowerCase().endsWith('.shp')) shp = join(dir, base);
  }
  if (!shp) throw new Error(`pas de couche S_FGEOL dans ${zipPath}`);
  return shp;
}

async function processArchive(
  archive: string,
  deps: PolygonIndex<{ code: string }>,
): Promise<FeatureCollection<UnitProps>> {
  const key = archive.replace(/\.zip$/, '');
  const zip = await download(MIRROR + archive, join(CACHE, 'charm50', 'zip', archive), { timeoutMs: 1_800_000 });
  const shp = await extractPolygons(zip, join(CACHE, 'charm50', key));
  const out = await mapshaper.applyCommands(
    `-i "${shp}" encoding=cp1252 -proj wgs84 -dissolve2 NOTATION,DESCR -simplify interval=${SIMPLIFY_METERS} keep-shapes ` +
      `-filter-slivers min-area=20000 -explode -o format=geojson precision=0.0001 out.json`,
  );
  const fc = JSON.parse(out['out.json'].toString()) as FeatureCollection<{ NOTATION?: string; DESCR?: string }>;
  const codes = key.replace('GEO050K_HARM_', '').split('_').map(depCode);

  // Regroupe les morceaux par (notation, légende, département) en multipolygones.
  // Une archive groupée (Île-de-France, 59/62) est répartie entre ses départements selon la position.
  const groups = new Map<string, { props: UnitProps; polygons: PolygonCoords[] }>();
  for (const f of fc.features) {
    if (!f.geometry) continue;
    const n = (f.properties.NOTATION ?? '').trim();
    const d = (f.properties.DESCR ?? '').trim();
    let dep = codes[0];
    if (codes.length > 1) {
      const c = roughCenter(f.geometry);
      const found = c ? deps.find(c[0], c[1])?.properties.code : undefined;
      if (found && codes.includes(found)) dep = found;
    }
    const k = `${n}|${d}|${dep}`;
    let g = groups.get(k);
    if (!g) {
      g = { props: { n, d, dep }, polygons: [] };
      groups.set(k, g);
    }
    g.polygons.push(...polygonsOf(f.geometry));
  }
  return {
    type: 'FeatureCollection',
    features: [...groups.values()].map((g) => ({
      type: 'Feature',
      properties: g.props,
      geometry: { type: 'MultiPolygon', coordinates: g.polygons },
    })),
  };
}

async function main() {
  const wanted = arg('depts');
  const archives = await listArchives();
  const codes = wanted === 'all' ? [...archives.keys()] : wanted ? wanted.split(',').map((s) => s.trim()) : DEMO_DEPTS;
  const todo = [...new Set(codes.map((c) => archives.get(c)).filter((a): a is string => !!a))];
  const missing = codes.filter((c) => !archives.has(c));
  if (missing.length) log(`départements sans archive : ${missing.join(', ')}`);

  const depFc = await readJson<FeatureCollection<{ code: string }>>(join(CACHE, 'admin', 'departements.geojson'));
  const deps = new PolygonIndex(depFc.features);

  for (const archive of todo) {
    const target = join(CACHE, 'geology', archive.replace(/\.zip$/, '.json'));
    if (await exists(target)) {
      log(`${archive} : déjà traité`);
      continue;
    }
    const t = Date.now();
    const fc = await processArchive(archive, deps);
    await writeJson(target, fc);
    const unknownAge = fc.features.filter((f) => !interpretUnit(f.properties.n, f.properties.d).age).length;
    log(`${archive} : ${fc.features.length} unités, ${unknownAge} sans âge reconnu (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
}

await main();
