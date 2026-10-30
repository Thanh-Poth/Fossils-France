import { describe, expect, it } from 'vitest';
import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { siteMatches, zoneFilterExpression, zoneMatches, type ZoneProps } from '../src/lib/filters.ts';
import type { Filters } from '../src/lib/types.ts';
import { parseHash, serializeHash, DEFAULT_STATE } from '../src/lib/hash.ts';

const none: Filters = { period: '', dep: '', types: [], minScore: 0 };

describe('filtres des sites', () => {
  const quarry = { type: 'carriere' as const, dep: '14', maxMa: 168, minMa: 165, scores: { ammonites: 70 } };

  it('laisse tout passer sans filtre', () => {
    expect(siteMatches(quarry, 'ammonites', none)).toBe(true);
  });

  it('filtre par type, département, période et score', () => {
    expect(siteMatches(quarry, 'ammonites', { ...none, types: ['falaise'] })).toBe(false);
    expect(siteMatches(quarry, 'ammonites', { ...none, types: ['carriere', 'falaise'] })).toBe(true);
    expect(siteMatches(quarry, 'ammonites', { ...none, dep: '76' })).toBe(false);
    expect(siteMatches(quarry, 'ammonites', { ...none, period: 'jurassique' })).toBe(true);
    expect(siteMatches(quarry, 'ammonites', { ...none, period: 'cretace' })).toBe(false);
    expect(siteMatches(quarry, 'ammonites', { ...none, minScore: 70 })).toBe(true);
    expect(siteMatches(quarry, 'ammonites', { ...none, minScore: 71 })).toBe(false);
    expect(siteMatches(quarry, 'trilobites', { ...none, minScore: 10 })).toBe(false);
  });

  it("exclut les sites sans âge quand une période est choisie", () => {
    expect(siteMatches({ type: 'falaise' }, 'ammonites', { ...none, period: 'jurassique' })).toBe(false);
  });
});

describe('filtres des zones : fonction JS et expression MapLibre concordent', () => {
  const zones: ZoneProps[] = [
    { dep: '14', b: 168.2, t: 165.3, s_ammonites: 80, s_trilobites: 0 },
    { dep: '14', b: 100.5, t: 93.9, s_ammonites: 40 },
    { dep: '76', b: 89.8, t: 66, s_ammonites: 30 },
    { dep: '34', b: 485.4, t: 443.8, s_trilobites: 95 },
    { dep: '14', s_ammonites: 5 },
  ];
  const cases: Array<[string, Filters]> = [
    ['ammonites', none],
    ['ammonites', { ...none, minScore: 50 }],
    ['ammonites', { ...none, dep: '14' }],
    ['ammonites', { ...none, period: 'cretace' }],
    ['trilobites', none],
    ['trilobites', { ...none, period: 'ordovicien', minScore: 90 }],
  ];

  for (const [fossil, f] of cases) {
    it(`${fossil} ${JSON.stringify(f)}`, () => {
      const compiled = featureFilter(zoneFilterExpression(fossil, f), 'layers[0].filter');
      for (const props of zones) {
        const feature = { type: 'Polygon' as const, properties: props, geometry: [] };
        const viaExpr = compiled.filter({ zoom: 10 }, feature as never);
        expect(viaExpr).toBe(zoneMatches(props, fossil, f));
      }
    });
  }

  it("masque toujours les zones de score nul", () => {
    expect(zoneMatches({ dep: '14', s_ammonites: 0 }, 'ammonites', none)).toBe(false);
  });
});

describe("état dans l'URL", () => {
  it('fait un aller-retour complet', () => {
    const state = {
      fossil: 'trilobites',
      filters: { period: 'ordovicien' as const, dep: '34', types: ['falaise' as const, 'paleo' as const], minScore: 40 },
      heatmap: true,
      hidden: ['protected' as const],
      basemap: 'local' as const,
    };
    const hash = serializeHash(state, '#map=8/43.5/3.2');
    expect(hash).toContain('map=8/43.5/3.2');
    expect(parseHash(hash)).toEqual(state);
  });

  it("omet les valeurs par défaut", () => {
    expect(serializeHash(DEFAULT_STATE, '')).toBe('#');
  });

  it('ignore les valeurs invalides', () => {
    const s = parseHash('#f=dinosaures&per=xyz&dep=999999&min=500&ty=foo,falaise');
    expect(s.fossil).toBe(DEFAULT_STATE.fossil);
    expect(s.filters.period).toBe('');
    expect(s.filters.dep).toBe('');
    expect(s.filters.minScore).toBe(100);
    expect(s.filters.types).toEqual(['falaise']);
  });
});
