import type { PeriodId, Reliability, SiteType, SourceId } from './lib/types.ts';
import type { BBox } from './lib/geo.ts';

/** Propriétés d'un site telles que publiées dans data/sites.json (clés courtes, champs vides omis). */
export interface RawSiteProps {
  id: string;
  ty: SiteType;
  nm: string;
  cm?: string;
  dep?: string;
  fo?: string[];
  tx?: string[];
  oc?: number;
  rel: Reliability;
  /** Références : source, libellé (absent s'il vaut le nom du site), identifiant ou URL, licence. */
  refs: Array<{ s: SourceId; l?: string; u?: string; li: string }>;
  b?: number;
  t?: number;
  iv?: string;
  /** Indice dans la table `legends` (notation, description de l'unité géologique). */
  u?: number;
  prot?: string;
  /** Attribut OpenStreetMap `access`. */
  oa?: string;
  sc: Record<string, number>;
}

export interface SitesFile {
  legends: Array<[string, string]>;
  features: Array<{ geometry: { coordinates: [number, number] }; properties: RawSiteProps }>;
}

/** Site prêt pour l'affichage (légende et conseil d'accès résolus). */
export interface SiteProps {
  id: string;
  ty: SiteType;
  nm: string;
  cm?: string;
  dep?: string;
  fo: string[];
  tx: string[];
  oc: number;
  rel: Reliability;
  refs: Array<{ s: string; l: string; u?: string; li: string }>;
  b?: number;
  t?: number;
  iv?: string;
  n?: string;
  d?: string;
  prot?: string;
  acc: string;
  sc: Record<string, number>;
}

export interface ZoneProps {
  n: string;
  d: string;
  dep: string;
  p: PeriodId | '';
  l: string;
  e: string;
  k: string;
  b?: number;
  t?: number;
  [key: string]: string | number | undefined;
}

export interface DepIndexEntry {
  dep: string;
  nom: string;
  bbox: BBox;
  file: string;
  units: number;
  bytes: number;
}

export interface GbifDataset {
  key: string;
  title: string;
  publisher: string;
  license: string;
  doi: string;
  count: number;
}

export interface Meta {
  generated: string;
  departements: string[];
  counts: {
    pbdb: number;
    gbif: number;
    sites: number;
    zones: number;
    protected: number;
    byType: Record<string, number>;
    /** Nombre d'unités géologiques de score ≥ 50, par fossile. */
    favorable: Record<string, number>;
  };
}

/** URL d'un fichier de données relative à la page (fonctionne aussi dans un sous-dossier GitHub Pages). */
export function dataUrl(path: string): string {
  return new URL(`data/${path}`, document.baseURI).href;
}

export async function loadJson<T>(path: string): Promise<T> {
  const res = await fetch(dataUrl(path));
  if (!res.ok) throw new Error(`${path} : HTTP ${res.status}`);
  return (await res.json()) as T;
}
