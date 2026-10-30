export type PeriodId =
  | 'precambrien'
  | 'cambrien'
  | 'ordovicien'
  | 'silurien'
  | 'devonien'
  | 'carbonifere'
  | 'permien'
  | 'trias'
  | 'jurassique'
  | 'cretace'
  | 'paleogene'
  | 'neogene'
  | 'quaternaire';

export type LithClass =
  | 'calcaire'
  | 'marne'
  | 'craie'
  | 'argile'
  | 'sable'
  | 'falun'
  | 'gres'
  | 'schiste'
  | 'conglomerat'
  | 'charbon'
  | 'evaporite'
  | 'dolomie'
  | 'tuf'
  | 'silice';

export type Env = 'marin' | 'continental' | 'mixte' | 'inconnu';

export type UnitKind = 'sedimentaire' | 'superficiel' | 'magmatique' | 'metamorphique' | 'inconnu';

/** Intervalle d'âge en millions d'années : base (plus ancien) ≥ top (plus récent). */
export interface AgeRange {
  base: number;
  top: number;
}

/** Unité géologique interprétée à partir d'une légende de carte. */
export interface GeoUnit {
  notation: string;
  descr: string;
  age: AgeRange | null;
  period: PeriodId | null;
  liths: LithClass[];
  env: Env;
  kind: UnitKind;
}

export interface FossilRange {
  from: number;
  to: number;
  weight: number;
}

export interface Fossil {
  id: string;
  name: string;
  color: string;
  taxon: { pbdb: string; gbif: string[] };
  summary: string;
  description: string;
  ranges: FossilRange[];
  periodText: string;
  env: { marin: number; continental: number };
  lith: Partial<Record<LithClass, number>>;
  keywords: string[];
  rocks: string;
  identification: string[];
  tools: string[];
}

export type SiteType =
  | 'occurrence'
  | 'paleo'
  | 'carriere'
  | 'carriere_abandonnee'
  | 'falaise'
  | 'affleurement'
  | 'inpg';

export type Reliability = 'haute' | 'moyenne' | 'faible';

export type SourceId = 'pbdb' | 'gbif' | 'osm' | 'inpg';

export interface SourceRef {
  source: SourceId;
  label: string;
  url?: string;
  license: string;
}

/** Occurrence fossile normalisée (PBDB ou GBIF). */
export interface Occurrence {
  source: 'pbdb' | 'gbif';
  id: string;
  lat: number;
  lon: number;
  fossil: string;
  taxon: string;
  locality: string;
  /** Âge déclaré par la source, en Ma. */
  maxMa?: number;
  minMa?: number;
  interval?: string;
  reliability: Reliability;
  url: string;
  license: string;
  datasetKey?: string;
  /** Clé de regroupement fournie par la source (collection PBDB…). */
  groupKey?: string;
}

/** Site affiché sur la carte. */
export interface Site {
  id: string;
  type: SiteType;
  lat: number;
  lon: number;
  name: string;
  fossils: string[];
  taxa: string[];
  occurrences: number;
  reliability: Reliability;
  refs: SourceRef[];
  sources: SourceId[];
  maxMa?: number;
  minMa?: number;
  interval?: string;
  /** Champs ajoutés lors de la préparation (commune, géologie, protection). */
  commune?: string;
  dep?: string;
  notation?: string;
  unit?: string;
  period?: PeriodId | null;
  protectedArea?: string;
  access?: string;
  scores?: Record<string, number>;
}

export interface Filters {
  period: PeriodId | '';
  dep: string;
  types: SiteType[];
  minScore: number;
}
