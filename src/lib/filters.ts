import type { FilterSpecification } from 'maplibre-gl';
import type { Filters, PeriodId, SiteType } from './types.ts';
import { PERIOD_BY_ID } from './stratigraphy.ts';

/** Propriétés minimales d'un site nécessaires au filtrage. */
export interface FilterableSite {
  type: SiteType;
  dep?: string;
  maxMa?: number;
  minMa?: number;
  scores?: Record<string, number>;
}

/** Propriétés d'un polygone de zone favorable (clés courtes du GeoJSON publié). */
export interface ZoneProps {
  dep: string;
  b?: number;
  t?: number;
  [score: `s_${string}`]: number | undefined;
}

export const DEFAULT_FILTERS: Filters = { period: '', dep: '', types: [], minScore: 0 };

function overlapsPeriod(period: PeriodId, base?: number, top?: number): boolean {
  if (base === undefined || top === undefined) return false;
  const p = PERIOD_BY_ID[period];
  return base > p.top && top < p.base;
}

export function siteMatches(site: FilterableSite, fossilId: string, f: Filters): boolean {
  if (f.types.length > 0 && !f.types.includes(site.type)) return false;
  if (f.dep && site.dep !== f.dep) return false;
  if (f.period && !overlapsPeriod(f.period, site.maxMa, site.minMa)) return false;
  if (f.minScore > 0 && (site.scores?.[fossilId] ?? 0) < f.minScore) return false;
  return true;
}

export function zoneMatches(props: ZoneProps, fossilId: string, f: Filters): boolean {
  if (f.dep && props.dep !== f.dep) return false;
  if (f.period && !overlapsPeriod(f.period, props.b, props.t)) return false;
  const s = props[`s_${fossilId}`] ?? 0;
  return s >= Math.max(1, f.minScore);
}

/** Même logique que `zoneMatches`, exprimée en filtre MapLibre (évalué par le moteur de rendu). */
export function zoneFilterExpression(fossilId: string, f: Filters): FilterSpecification {
  const clauses: unknown[] = [['>=', ['coalesce', ['get', `s_${fossilId}`], 0], Math.max(1, f.minScore)]];
  if (f.dep) clauses.push(['==', ['get', 'dep'], f.dep]);
  if (f.period) {
    const p = PERIOD_BY_ID[f.period];
    clauses.push(['has', 'b'], ['has', 't'], ['>', ['get', 'b'], p.top], ['<', ['get', 't'], p.base]);
  }
  return ['all', ...clauses] as FilterSpecification;
}
