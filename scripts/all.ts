/**
 * Prépare toutes les données, dans l'ordre. Les arguments sont transmis à chaque script
 * (ex. : node scripts/all.ts --depts=all --refresh).
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, log } from './lib/util.ts';

const STEPS = [
  'fetch-admin.ts',
  'fetch-glyphs.ts',
  'fetch-geology.ts',
  'fetch-protected.ts',
  'fetch-pbdb.ts',
  'fetch-gbif.ts',
  'fetch-osm.ts',
  'build.ts',
];

for (const step of STEPS) {
  log(`=== ${step}`);
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', step), ...process.argv.slice(2)], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`Échec de ${step} (code ${r.status})`);
    process.exit(r.status ?? 1);
  }
}
log('Données prêtes dans public/data');
