import type { Filters, PeriodId, SiteType } from './types.ts';
import { FOSSIL_BY_ID, DEFAULT_FOSSIL } from './fossils.ts';
import { PERIOD_BY_ID } from './stratigraphy.ts';
import { SITE_TYPES } from './sites.ts';

export type LayerId = 'zones' | 'sites' | 'protected';
export type Basemap = 'osm' | 'local';

export interface AppState {
  fossil: string;
  filters: Filters;
  heatmap: boolean;
  hidden: LayerId[];
  basemap: Basemap;
}

export const DEFAULT_STATE: AppState = {
  fossil: DEFAULT_FOSSIL,
  filters: { period: '', dep: '', types: [], minScore: 0 },
  heatmap: false,
  hidden: [],
  basemap: 'osm',
};

const LAYERS: LayerId[] = ['zones', 'sites', 'protected'];

function params(hash: string): URLSearchParams {
  return new URLSearchParams(hash.replace(/^#/, ''));
}

/** Lit l'état depuis le fragment d'URL ; les valeurs invalides sont ignorées. */
export function parseHash(hash: string): AppState {
  const p = params(hash);
  const fossil = p.get('f') ?? '';
  const period = p.get('per') ?? '';
  const dep = p.get('dep') ?? '';
  const min = Number(p.get('min') ?? '0');
  const types = (p.get('ty') ?? '')
    .split(',')
    .filter((t): t is SiteType => (SITE_TYPES as string[]).includes(t));
  const hidden = (p.get('hide') ?? '').split(',').filter((l): l is LayerId => (LAYERS as string[]).includes(l));
  return {
    fossil: FOSSIL_BY_ID[fossil] ? fossil : DEFAULT_STATE.fossil,
    filters: {
      period: period in PERIOD_BY_ID ? (period as PeriodId) : '',
      dep: /^(\d{2,3}|2[AB])$/.test(dep) ? dep : '',
      types,
      minScore: Number.isFinite(min) ? Math.max(0, Math.min(100, Math.round(min))) : 0,
    },
    heatmap: p.get('heat') === '1',
    hidden,
    basemap: p.get('fond') === 'local' ? 'local' : 'osm',
  };
}

/** Écrit l'état dans le fragment en conservant les autres paramètres (dont `map`, géré par MapLibre). */
export function serializeHash(state: AppState, currentHash: string): string {
  const p = params(currentHash);
  const set = (k: string, v: string, def = '') => (v && v !== def ? p.set(k, v) : p.delete(k));
  set('f', state.fossil, DEFAULT_STATE.fossil);
  set('per', state.filters.period);
  set('dep', state.filters.dep);
  set('ty', state.filters.types.join(','));
  set('min', state.filters.minScore ? String(state.filters.minScore) : '');
  set('heat', state.heatmap ? '1' : '');
  set('hide', state.hidden.join(','));
  set('fond', state.basemap === 'local' ? 'local' : '');
  // URLSearchParams encode « / » en %2F, ce qui casserait le paramètre `map` de MapLibre.
  return '#' + p.toString().replace(/%2F/g, '/').replace(/%2C/g, ',');
}
