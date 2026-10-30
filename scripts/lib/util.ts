import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Téléchargements bruts (exclu de git). */
export const CACHE = join(ROOT, '.cache');
/** Données publiées avec le site. */
export const OUT = join(ROOT, 'public', 'data');

/** User-Agent neutre : aucune information personnelle. */
const USER_AGENT = 'fossiles-france-data-builder/0.1 (open data build script)';

export function log(...args: unknown[]): void {
  console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...args);
}

export async function ensureDir(path: string): Promise<void> {
  await mkdir(path, { recursive: true });
}

export async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T;
}

export async function writeJson(path: string, data: unknown, pretty = false): Promise<number> {
  await ensureDir(dirname(path));
  const text = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  await writeFile(path, text);
  return text.length;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FetchOptions {
  method?: string;
  body?: string;
  headers?: Record<string, string>;
  retries?: number;
  timeoutMs?: number;
}

/**
 * Une tentative : en-têtes ET corps lus sous le même minuteur. Un serveur qui cesse d'envoyer
 * en cours de corps bloquait sinon indéfiniment (constaté avec GBIF malgré AbortSignal.timeout).
 */
async function attempt(url: string, opts: FetchOptions): Promise<Buffer> {
  const ms = opts.timeoutMs ?? 300_000;
  const ctrl = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`délai dépassé (${ms / 1000} s) pour ${url}`);
      ctrl.abort(err);
      reject(err);
    }, ms);
  });
  const work = (async () => {
    const res = await fetch(url, {
      method: opts.method ?? 'GET',
      body: opts.body,
      headers: { 'User-Agent': USER_AGENT, ...opts.headers },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      await res.body?.cancel();
      if (res.status < 500 && res.status !== 429) throw new Error(`HTTP ${res.status} pour ${url}`);
      throw new Error(`HTTP ${res.status} (temporaire) pour ${url}`);
    }
    return Buffer.from(await res.arrayBuffer());
  })();
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
    work.catch(() => undefined); // la tentative abandonnée ne doit pas lever d'erreur non gérée
  }
}

/** Requête HTTP avec reprises et attente exponentielle (serveurs publics parfois saturés). */
export async function fetchBuffer(url: string, opts: FetchOptions = {}): Promise<Buffer> {
  const retries = opts.retries ?? 5;
  let delay = 2000;
  for (let n = 0; ; n++) {
    try {
      return await attempt(url, opts);
    } catch (err) {
      const msg = (err as Error).message;
      if (n >= retries || /HTTP 4\d\d(?! \(temp)/.test(msg)) throw err;
      log(`  nouvel essai dans ${delay / 1000} s : ${msg}`);
      await sleep(delay);
      delay = Math.min(delay * 2, 120_000);
    }
  }
}

export async function fetchText(url: string, opts?: FetchOptions): Promise<string> {
  return (await fetchBuffer(url, opts)).toString('utf8');
}

export async function fetchJson<T>(url: string, opts?: FetchOptions): Promise<T> {
  return JSON.parse(await fetchText(url, opts)) as T;
}

/** Télécharge un fichier dans le cache s'il n'y est pas déjà ; renvoie son chemin. */
export async function download(url: string, cachePath: string, opts?: FetchOptions): Promise<string> {
  if (await exists(cachePath)) return cachePath;
  log(`téléchargement ${url}`);
  const data = await fetchBuffer(url, opts);
  await ensureDir(dirname(cachePath));
  await writeFile(cachePath, data);
  return cachePath;
}

/** JSON mis en cache sur disque (évite de réinterroger les API à chaque build). */
export async function cachedJson<T>(cachePath: string, produce: () => Promise<T>, refresh = false): Promise<T> {
  if (!refresh && (await exists(cachePath))) return readJson<T>(cachePath);
  const data = await produce();
  await writeJson(cachePath, data);
  return data;
}

export function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

export const REFRESH = process.argv.includes('--refresh');

export function round(x: number, digits = 5): number {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

export interface Feature<P = Record<string, unknown>> {
  type: 'Feature';
  id?: string | number;
  properties: P;
  geometry: { type: string; coordinates: unknown };
}

export interface FeatureCollection<P = Record<string, unknown>> {
  type: 'FeatureCollection';
  features: Array<Feature<P>>;
}

/** Codes des départements de France métropolitaine (01 à 95, 2A, 2B). */
export const isMetroDep = (code: string): boolean => /^(0[1-9]|[1-8]\d|9[0-5]|2[AB])$/.test(code);
