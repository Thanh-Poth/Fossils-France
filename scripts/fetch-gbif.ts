/**
 * Occurrences GBIF de spécimens fossiles (basisOfRecord = FOSSIL_SPECIMEN) en France métropolitaine.
 * Licence propre à chaque jeu de données (CC0, CC BY ou CC BY-NC) : conservée par site et listée
 * dans public/data/attributions.json.
 */
import { join } from 'node:path';
import { CACHE, OUT, arg, cachedJson, fetchJson, log, writeJson, REFRESH } from './lib/util.ts';
import { FOSSILS } from '../src/lib/fossils.ts';
import { METRO_BBOX } from '../src/lib/geo.ts';
import { binomial, gbifReliability } from '../src/lib/sites.ts';
import { ageOfEnglishInterval, frenchInterval } from '../src/lib/stratigraphy.ts';
import type { Occurrence } from '../src/lib/types.ts';

const API = 'https://api.gbif.org/v1';
const PAGE = 300;
/** Plafond technique de l'API de recherche GBIF (offset + limit). */
const API_MAX = 100_000;
/**
 * Plafond par fossile, par politesse envers l'API publique (débit réduit au-delà de quelques
 * centaines de Mo). Les groupes très fournis (bivalves, gastéropodes, plantes) sont alors
 * échantillonnés. --gbif-max=100000 pour tout télécharger.
 */
const MAX_RECORDS = Math.min(API_MAX, Number(arg('gbif-max') ?? 9000));

interface GbifRecord {
  key: number;
  decimalLatitude: number;
  decimalLongitude: number;
  coordinateUncertaintyInMeters?: number;
  scientificName?: string;
  acceptedScientificName?: string;
  genus?: string;
  locality?: string;
  verbatimLocality?: string;
  municipality?: string;
  county?: string;
  earliestAgeOrLowestStage?: string;
  latestAgeOrHighestStage?: string;
  earliestEpochOrLowestSeries?: string;
  earliestPeriodOrLowestSystem?: string;
  datasetKey: string;
  license?: string;
}

type Slim = Pick<
  GbifRecord,
  | 'key'
  | 'decimalLatitude'
  | 'decimalLongitude'
  | 'coordinateUncertaintyInMeters'
  | 'scientificName'
  | 'genus'
  | 'locality'
  | 'municipality'
  | 'earliestAgeOrLowestStage'
  | 'latestAgeOrHighestStage'
  | 'earliestEpochOrLowestSeries'
  | 'earliestPeriodOrLowestSystem'
  | 'datasetKey'
  | 'license'
>;

export function licenseLabel(url = ''): string {
  if (/zero|cc0/i.test(url)) return 'CC0 1.0';
  if (/by-nc/i.test(url)) return 'CC BY-NC 4.0';
  if (/by/i.test(url)) return 'CC BY 4.0';
  return url || 'inconnue';
}

async function resolveKeys(names: string[]): Promise<number[]> {
  const keys: number[] = [];
  for (const name of names) {
    const m = await cachedJson(join(CACHE, 'gbif', 'taxa', `${name}.json`), () =>
      fetchJson<{ usageKey?: number; matchType: string; rank?: string }>(`${API}/species/match?name=${encodeURIComponent(name)}&strict=true`),
    );
    if (m.usageKey && m.matchType === 'EXACT') keys.push(m.usageKey);
    else log(`  taxon GBIF introuvable : ${name}`);
  }
  return keys;
}

async function fetchFossil(taxonKeys: number[]): Promise<Slim[]> {
  const out: Slim[] = [];
  const base =
    `${API}/occurrence/search?country=FR&basisOfRecord=FOSSIL_SPECIMEN&hasCoordinate=true&hasGeospatialIssue=false` +
    `&decimalLatitude=${METRO_BBOX[1]},${METRO_BBOX[3]}&decimalLongitude=${METRO_BBOX[0]},${METRO_BBOX[2]}` +
    taxonKeys.map((k) => `&taxonKey=${k}`).join('');
  for (let offset = 0; offset < MAX_RECORDS && offset + PAGE <= API_MAX; offset += PAGE) {
    const page = await fetchJson<{ results: GbifRecord[]; endOfRecords: boolean; count: number }>(`${base}&limit=${PAGE}&offset=${offset}`, {
      timeoutMs: 180_000,
    });
    for (const r of page.results) {
      out.push({
        key: r.key,
        decimalLatitude: r.decimalLatitude,
        decimalLongitude: r.decimalLongitude,
        coordinateUncertaintyInMeters: r.coordinateUncertaintyInMeters,
        scientificName: r.acceptedScientificName ?? r.scientificName,
        genus: r.genus,
        locality: r.locality ?? r.verbatimLocality,
        municipality: r.municipality ?? r.county,
        earliestAgeOrLowestStage: r.earliestAgeOrLowestStage,
        latestAgeOrHighestStage: r.latestAgeOrHighestStage,
        earliestEpochOrLowestSeries: r.earliestEpochOrLowestSeries,
        earliestPeriodOrLowestSystem: r.earliestPeriodOrLowestSystem,
        datasetKey: r.datasetKey,
        license: r.license,
      });
    }
    if (offset === 0) log(`  ${page.count} enregistrements à télécharger`);
    else if ((offset / PAGE) % 20 === 0) log(`  … ${offset} / ${page.count}`);
    if (page.endOfRecords) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (out.length >= MAX_RECORDS) log(`  plafond atteint : ${out.length} enregistrements conservés (--gbif-max pour l'augmenter)`);
  return out;
}

async function main() {
  const all: Occurrence[] = [];
  const datasetCounts = new Map<string, number>();
  for (const fossil of FOSSILS) {
    const keys = await resolveKeys(fossil.taxon.gbif);
    if (keys.length === 0) continue;
    log(`GBIF ${fossil.name} (taxons ${keys.join(', ')})`);
    const records = await cachedJson(join(CACHE, 'gbif', `${fossil.id}.json`), () => fetchFossil(keys), REFRESH);
    for (const r of records) {
      const stage = r.earliestAgeOrLowestStage ?? r.earliestEpochOrLowestSeries ?? r.earliestPeriodOrLowestSystem;
      const upper = r.latestAgeOrHighestStage;
      const a1 = ageOfEnglishInterval(stage);
      const a2 = ageOfEnglishInterval(upper);
      const age = a1 && a2 ? { base: Math.max(a1.base, a2.base), top: Math.min(a1.top, a2.top) } : a1;
      all.push({
        source: 'gbif',
        id: String(r.key),
        lat: r.decimalLatitude,
        lon: r.decimalLongitude,
        fossil: fossil.id,
        taxon: binomial(r.scientificName ?? '') || r.genus || fossil.name,
        locality: r.locality || r.municipality || '',
        maxMa: age?.base,
        minMa: age?.top,
        interval: stage ? [stage, upper].filter(Boolean).map((x) => frenchInterval(x!)).join(' – ') : undefined,
        reliability: gbifReliability(r.coordinateUncertaintyInMeters, r.decimalLatitude, r.decimalLongitude),
        url: `https://www.gbif.org/occurrence/${r.key}`,
        license: licenseLabel(r.license),
        datasetKey: r.datasetKey,
      });
      datasetCounts.set(r.datasetKey, (datasetCounts.get(r.datasetKey) ?? 0) + 1);
    }
    log(`  ${records.length} occurrences conservées`);
  }
  await writeJson(join(CACHE, 'occurrences-gbif.json'), all);

  // Attribution de chaque jeu de données (exigée par les licences CC BY).
  const datasets = [];
  for (const [key, count] of [...datasetCounts.entries()].sort((a, b) => b[1] - a[1])) {
    const d = await cachedJson(join(CACHE, 'gbif', 'datasets', `${key}.json`), () =>
      fetchJson<{ title: string; license?: string; doi?: string; publishingOrganizationKey?: string }>(`${API}/dataset/${key}`),
    );
    const org = d.publishingOrganizationKey
      ? await cachedJson(join(CACHE, 'gbif', 'orgs', `${d.publishingOrganizationKey}.json`), () =>
          fetchJson<{ title: string }>(`${API}/organization/${d.publishingOrganizationKey}`),
        )
      : { title: '' };
    datasets.push({ key, title: d.title, publisher: org.title, license: licenseLabel(d.license), doi: d.doi ?? '', count });
  }
  await writeJson(join(OUT, 'gbif-datasets.json'), datasets);
  log(`GBIF : ${all.length} occurrences, ${datasets.length} jeux de données`);
}

await main();
