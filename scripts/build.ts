/**
 * Assemble les données publiées dans public/data :
 * - geology/<département>.json : zones favorables (score par fossile, explication recalculable) ;
 * - geology/index.json et geology/overview.json (vue simplifiée pour les petites échelles) ;
 * - sites.json : sites connus (occurrences PBDB/GBIF fusionnées, OSM, INPG) ;
 * - meta.json : date de préparation et volumes par source.
 */
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import mapshaper from 'mapshaper';
import { CACHE, OUT, exists, log, readJson, round, writeJson, type Feature, type FeatureCollection } from './lib/util.ts';

import { PolygonIndex } from './lib/spatial.ts';
import { FOSSILS } from '../src/lib/fossils.ts';
import { interpretUnit } from '../src/lib/lithology.ts';
import { scoreUnit } from '../src/lib/score.ts';
import { aggregateOccurrences, compactRefUrl, osmSiteType, SOURCE_LABELS } from '../src/lib/sites.ts';
import { bboxOfPolygon, mergeBBox, polygonsOf, type BBox } from '../src/lib/geo.ts';
import { periodOf } from '../src/lib/stratigraphy.ts';
import type { GeoUnit, Occurrence, Site } from '../src/lib/types.ts';

/** Une falaise n'est retenue que si elle entaille un terrain favorable à au moins un fossile. */
const CLIFF_MIN_SCORE = 50;
/**
 * OSM découpe souvent un même escarpement en dizaines de segments (≈ 250 000 en France) :
 * on n'en garde qu'un par maille d'environ 1 km, de préférence nommé.
 */
const CLIFF_CELL_DEG = 0.01;

interface UnitProps {
  n: string;
  d: string;
  dep: string;
}

interface Zone {
  feature: Feature<UnitProps>;
  unit: GeoUnit;
  evidence: Map<string, number>;
}

const OSM_DEFAULT_NAMES: Record<string, string> = {
  carriere: 'Carrière',
  carriere_abandonnee: 'Ancienne carrière',
  falaise: 'Falaise',
  paleo: 'Site paléontologique',
  affleurement: 'Affleurement',
};

async function loadZones(): Promise<Zone[]> {
  const dir = join(CACHE, 'geology');
  const zones: Zone[] = [];
  const units = new Map<string, GeoUnit>();
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.json'))) {
    const fc = await readJson<FeatureCollection<UnitProps>>(join(dir, file));
    for (const feature of fc.features) {
      const key = `${feature.properties.n}|${feature.properties.d}`;
      let unit = units.get(key);
      if (!unit) {
        unit = interpretUnit(feature.properties.n, feature.properties.d);
        units.set(key, unit);
      }
      zones.push({ feature, unit, evidence: new Map() });
    }
  }
  return zones;
}

async function main() {
  const zones = await loadZones();
  log(`géologie : ${zones.length} unités chargées`);
  const zoneIndex = new PolygonIndex(zones.map((z, i) => ({ ...z.feature, properties: { i } })));
  const zoneAt = (lon: number, lat: number) => {
    const f = zoneIndex.find(lon, lat);
    return f ? zones[f.properties.i] : null;
  };

  const communes = new PolygonIndex(
    (await readJson<FeatureCollection<{ code: string; nom: string; departement: string }>>(join(CACHE, 'admin', 'communes.geojson'))).features,
  );
  const protectedFc = await readJson<FeatureCollection<{ nm: string; ty: string }>>(join(OUT, 'protected.json'));
  const protectedIndex = new PolygonIndex(protectedFc.features);

  // 1. Occurrences fossiles fusionnées en sites.
  const occurrences: Occurrence[] = [];
  for (const src of ['pbdb', 'gbif']) {
    const path = join(CACHE, `occurrences-${src}.json`);
    if (await exists(path)) occurrences.push(...(await readJson<Occurrence[]>(path)));
    else log(`  ${src} : aucune donnée (script non exécuté)`);
  }
  const sites: Site[] = aggregateOccurrences(occurrences);
  log(`occurrences : ${occurrences.length} → ${sites.length} sites`);

  // 2. Preuves : nombre de sites signalant chaque fossile dans chaque unité géologique.
  for (const s of sites) {
    const z = zoneAt(s.lon, s.lat);
    if (!z) continue;
    for (const f of s.fossils) z.evidence.set(f, (z.evidence.get(f) ?? 0) + 1);
  }

  // 3. Scores finaux des zones.
  const zoneScores = zones.map((z) => {
    const scores: Record<string, number> = {};
    for (const fossil of FOSSILS) scores[fossil.id] = scoreUnit(fossil, z.unit, z.evidence.get(fossil.id) ?? 0).score;
    return scores;
  });
  const bestScore = (i: number) => Math.max(...Object.values(zoneScores[i]));

  // 4. Sites OpenStreetMap.
  const osmPath = join(CACHE, 'osm.json');
  let cliffsDropped = 0;
  if (await exists(osmPath)) {
    const osm = await readJson<Array<{ id: string; lat: number; lon: number; tags: Record<string, string> }>>(osmPath);
    // Falaises nommées d'abord, pour qu'elles représentent leur maille.
    osm.sort((a, b) => Number(!!b.tags.name) - Number(!!a.tags.name));
    const cliffCells = new Set<string>();
    for (const o of osm) {
      const type = osmSiteType(o.tags);
      if (!type) continue;
      if (type === 'falaise') {
        const f = zoneIndex.find(o.lon, o.lat);
        const cell = `${Math.floor(o.lon / CLIFF_CELL_DEG)}:${Math.floor(o.lat / CLIFF_CELL_DEG)}`;
        if (!f || bestScore(f.properties.i) < CLIFF_MIN_SCORE || cliffCells.has(cell)) {
          cliffsDropped++;
          continue;
        }
        cliffCells.add(cell);
      }
      sites.push({
        id: `osm-${o.id.replace('/', '-')}`,
        type,
        lat: o.lat,
        lon: o.lon,
        name: o.tags.name ?? OSM_DEFAULT_NAMES[type],
        fossils: [],
        taxa: [],
        occurrences: 0,
        reliability: 'haute',
        refs: [{ source: 'osm', label: 'Objet OpenStreetMap', url: `https://www.openstreetmap.org/${o.id}`, license: 'ODbL 1.0' }],
        sources: ['osm'],
        access: o.tags.access,
      });
    }
  } else log('  osm : aucune donnée (script non exécuté)');

  // 5. Inventaire du patrimoine géologique.
  const inpgPath = join(CACHE, 'inpg.json');
  if (await exists(inpgPath)) {
    for (const p of await readJson<Array<{ id: string; name: string; url: string; lat: number; lon: number }>>(inpgPath)) {
      sites.push({
        id: `inpg-${p.id}`,
        type: 'inpg',
        lat: p.lat,
        lon: p.lon,
        name: p.name,
        fossils: [],
        taxa: [],
        occurrences: 0,
        reliability: 'haute',
        refs: [{ source: 'inpg', label: 'Fiche INPN', url: p.url, license: 'Licence Ouverte 2.0' }],
        sources: ['inpg'],
      });
    }
  }

  // 6. Enrichissement : commune, géologie, protection, scores, accès.
  const published: Site[] = [];
  for (const s of sites) {
    const c = communes.find(s.lon, s.lat);
    if (!c) continue; // hors de France métropolitaine (mer, pays voisins, outre-mer)
    const zf = zoneIndex.find(s.lon, s.lat);
    const z = zf ? zones[zf.properties.i] : null;
    const prot = protectedIndex.find(s.lon, s.lat);
    s.commune = c.properties.nom;
    s.dep = c.properties.departement;
    if (z) {
      s.notation = z.unit.notation;
      s.unit = z.unit.descr;
      if (s.maxMa === undefined && z.unit.age) {
        s.maxMa = z.unit.age.base;
        s.minMa = z.unit.age.top;
      }
    }
    s.period = s.maxMa !== undefined && s.minMa !== undefined ? periodOf({ base: s.maxMa, top: s.minMa }) : null;
    if (prot) s.protectedArea = `${prot.properties.ty} « ${prot.properties.nm} »`;
    s.scores = {};
    for (const fossil of FOSSILS) {
      const v = s.fossils.includes(fossil.id) ? 100 : zf ? zoneScores[zf.properties.i][fossil.id] : 0;
      if (v > 0) s.scores[fossil.id] = v;
    }
    published.push(s);
  }

  // Les légendes géologiques, répétées sur des milliers de sites, sont publiées une seule fois.
  const legends: Array<[string, string]> = [];
  const legendIndex = new Map<string, number>();
  const legendOf = (n?: string, d?: string) => {
    if (!d) return undefined;
    const key = `${n ?? ''}|${d}`;
    let i = legendIndex.get(key);
    if (i === undefined) {
      i = legends.push([n ?? '', d]) - 1;
      legendIndex.set(key, i);
    }
    return i;
  };
  const nonEmpty = <T,>(a: T[]) => (a.length ? a : undefined);

  const siteFc = {
    type: 'FeatureCollection',
    legends,
    features: published.map((s) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [round(s.lon), round(s.lat)] },
      properties: {
        id: s.id,
        ty: s.type,
        nm: s.name,
        cm: s.commune,
        dep: s.dep,
        fo: nonEmpty(s.fossils),
        tx: nonEmpty(s.taxa),
        oc: s.occurrences || undefined,
        rel: s.reliability,
        refs: s.refs.map((r) => ({
          s: r.source,
          l: r.label === s.name ? undefined : r.label,
          u: compactRefUrl(r.source, r.url),
          li: r.license,
        })),
        b: s.maxMa,
        t: s.minMa,
        iv: s.interval,
        u: legendOf(s.notation, s.unit),
        prot: s.protectedArea,
        oa: s.access,
        sc: s.scores,
      },
    })),
  };
  const siteBytes = await writeJson(join(OUT, 'sites.json'), siteFc);
  const byType: Record<string, number> = {};
  for (const s of published) byType[s.type] = (byType[s.type] ?? 0) + 1;
  log(`sites publiés : ${published.length} (${(siteBytes / 1e6).toFixed(1)} Mo)`, byType, `falaises écartées : ${cliffsDropped}`);

  // 7. Zones par département.
  const depNames = new Map(
    (await readJson<FeatureCollection<{ code: string; nom: string }>>(join(OUT, 'departements.json'))).features.map((f) => [
      f.properties.code,
      f.properties.nom,
    ]),
  );
  const byDep = new Map<string, Feature[]>();
  zones.forEach((z, i) => {
    const props: Record<string, unknown> = {
      n: z.unit.notation,
      d: z.unit.descr,
      dep: z.feature.properties.dep,
      p: z.unit.period ?? '',
      l: z.unit.liths.join(','),
      e: z.unit.env,
      k: z.unit.kind,
    };
    if (z.unit.age) {
      props.b = z.unit.age.base;
      props.t = z.unit.age.top;
    }
    for (const [id, v] of Object.entries(zoneScores[i])) if (v > 0) props[`s_${id}`] = v;
    for (const [id, v] of z.evidence) props[`ev_${id}`] = v;
    const list = byDep.get(z.feature.properties.dep) ?? [];
    list.push({ type: 'Feature', properties: props, geometry: z.feature.geometry });
    byDep.set(z.feature.properties.dep, list);
  });

  const geoDir = join(OUT, 'geology');
  if (await exists(geoDir)) await rm(geoDir, { recursive: true });
  const index = [];
  for (const [dep, features] of [...byDep.entries()].sort()) {
    let bbox: BBox | null = null;
    for (const f of features) for (const p of polygonsOf(f.geometry)) bbox = mergeBBox(bbox, bboxOfPolygon(p));
    const bytes = await writeJson(join(geoDir, `${dep}.json`), { type: 'FeatureCollection', features });
    index.push({ dep, nom: depNames.get(dep) ?? dep, bbox: bbox!.map((x) => round(x, 3)), file: `${dep}.json`, units: features.length, bytes });
  }
  await writeJson(join(geoDir, 'index.json'), index);
  log(`zones : ${index.length} départements, ${(index.reduce((a, x) => a + x.bytes, 0) / 1e6).toFixed(1)} Mo`);

  // 8. Vue d'ensemble très simplifiée pour les petites échelles.
  const scored = [...byDep.values()].flat().filter((f) => Object.keys(f.properties).some((k) => k.startsWith('s_')));
  const res = await mapshaper.applyCommands(
    '-i in.json -simplify interval=900 keep-shapes -filter-slivers min-area=4000000 -o format=geojson precision=0.001 out.json',
    { 'in.json': { type: 'FeatureCollection', features: structuredClone(scored) } },
  );
  const overview = JSON.parse(res['out.json'].toString()) as FeatureCollection;
  const ovBytes = await writeJson(join(geoDir, 'overview.json'), overview);
  log(`vue d'ensemble : ${overview.features.length} unités (${(ovBytes / 1e6).toFixed(1)} Mo)`);

  // 9. Métadonnées.
  const count = (src: string) => occurrences.filter((o) => o.source === src).length;
  await writeJson(
    join(OUT, 'meta.json'),
    {
      generated: new Date().toISOString().slice(0, 10),
      departements: index.map((x) => x.dep),
      counts: {
        pbdb: count('pbdb'),
        gbif: count('gbif'),
        sites: published.length,
        byType,
        zones: zones.length,
        protected: protectedFc.features.length,
        favorable: Object.fromEntries(FOSSILS.map((f) => [f.id, zoneScores.filter((s) => s[f.id] >= 50).length])),
      },
      sources: SOURCE_LABELS,
    },
    true,
  );
}

await main();
