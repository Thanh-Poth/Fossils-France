/**
 * Occurrences de la Paleobiology Database (CC BY 4.0) en France métropolitaine,
 * une requête par groupe de fossiles (nom de taxon PBDB défini dans data/fossils.json).
 */
import { join } from 'node:path';
import { CACHE, cachedJson, fetchJson, log, writeJson, REFRESH } from './lib/util.ts';
import { FOSSILS } from '../src/lib/fossils.ts';
import { inMetroBBox } from '../src/lib/geo.ts';
import { pbdbReliability } from '../src/lib/sites.ts';
import { frenchInterval } from '../src/lib/stratigraphy.ts';
import type { Occurrence } from '../src/lib/types.ts';

interface PbdbRecord {
  occurrence_no: string;
  collection_no: string;
  identified_name?: string;
  accepted_name?: string;
  early_interval?: string;
  late_interval?: string;
  max_ma?: number;
  min_ma?: number;
  lng: string;
  lat: string;
  geogscale?: string;
  latlng_precision?: string;
  latlng_basis?: string;
  collection_name?: string;
  county?: string;
}

const API = 'https://paleobiodb.org/data1.2/occs/list.json';

async function main() {
  const all: Occurrence[] = [];
  for (const fossil of FOSSILS) {
    const url = `${API}?base_name=${encodeURIComponent(fossil.taxon.pbdb)}&cc=FR&show=coords,loc,coll&vocab=pbdb&limit=all`;
    const data = await cachedJson(join(CACHE, 'pbdb', `${fossil.id}.json`), () => fetchJson<{ records: PbdbRecord[] }>(url), REFRESH);
    let kept = 0;
    let vague = 0;
    for (const r of data.records) {
      const lat = Number(r.lat);
      const lon = Number(r.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inMetroBBox(lat, lon)) continue;
      // Coordonnées données à l'échelle d'un bassin entier : inutilisables pour localiser un site.
      if ((r.geogscale ?? '').toLowerCase() === 'basin') {
        vague++;
        continue;
      }
      const interval = [r.early_interval, r.late_interval].filter(Boolean).map((x) => frenchInterval(x!)).join(' – ');
      all.push({
        source: 'pbdb',
        id: r.occurrence_no,
        groupKey: r.collection_no,
        lat,
        lon,
        fossil: fossil.id,
        taxon: r.accepted_name || r.identified_name || fossil.taxon.pbdb,
        locality: r.collection_name ?? '',
        maxMa: r.max_ma,
        minMa: r.min_ma,
        interval: interval || undefined,
        reliability: pbdbReliability(r.geogscale, r.latlng_precision, r.latlng_basis),
        url: `https://paleobiodb.org/classic/basicCollectionSearch?collection_no=${r.collection_no}`,
        license: 'CC BY 4.0',
      });
      kept++;
    }
    log(`PBDB ${fossil.name} : ${kept} occurrences (${vague} écartées, localisation trop vague)`);
  }
  await writeJson(join(CACHE, 'occurrences-pbdb.json'), all);
  log(`PBDB : ${all.length} occurrences au total`);
}

await main();
