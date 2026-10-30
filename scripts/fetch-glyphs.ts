/**
 * Glyphes de police (Noto Sans, licence OFL) pour les étiquettes de la carte,
 * hébergés avec le site : aucun appel à un serveur de polices tiers.
 */
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CACHE, ROOT, download, ensureDir, log } from './lib/util.ts';

const BASE = 'https://raw.githubusercontent.com/protomaps/basemaps-assets/main/fonts';
const FONT = 'Noto Sans Regular';
const RANGES = ['0-255', '256-511', '8192-8447'];

async function main() {
  const dest = join(ROOT, 'public', 'glyphs', FONT);
  await ensureDir(dest);
  for (const range of RANGES) {
    const cached = await download(`${BASE}/${encodeURIComponent(FONT)}/${range}.pbf`, join(CACHE, 'glyphs', `${range}.pbf`));
    await copyFile(cached, join(dest, `${range}.pbf`));
  }
  const ofl = await download(`${BASE}/OFL.txt`, join(CACHE, 'glyphs', 'OFL.txt'));
  await copyFile(ofl, join(ROOT, 'public', 'glyphs', 'OFL.txt'));
  log(`glyphes ${FONT} : ${RANGES.join(', ')}`);
}

await main();
