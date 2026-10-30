import { describe, expect, it } from 'vitest';
import {
  accessibilityOf,
  aggregateOccurrences,
  compactRefUrl,
  expandRefUrl,
  gbifReliability,
  osmSiteType,
  pbdbReliability,
} from '../src/lib/sites.ts';
import type { Occurrence } from '../src/lib/types.ts';

function occ(partial: Partial<Occurrence>): Occurrence {
  return {
    source: 'pbdb',
    id: '1',
    lat: 49.3,
    lon: -0.1,
    fossil: 'ammonites',
    taxon: 'Hildoceras',
    locality: 'Falaise A',
    reliability: 'moyenne',
    url: 'https://example.org/1',
    license: 'CC BY 4.0',
    ...partial,
  };
}

describe('fusion des occurrences', () => {
  it('supprime les doublons exacts', () => {
    const sites = aggregateOccurrences([occ({ id: '1' }), occ({ id: '1' })]);
    expect(sites).toHaveLength(1);
    expect(sites[0].occurrences).toBe(1);
  });

  it('regroupe une collection PBDB en un seul site', () => {
    const sites = aggregateOccurrences([
      occ({ id: '1', groupKey: 'c1', taxon: 'Hildoceras' }),
      occ({ id: '2', groupKey: 'c1', taxon: 'Belemnites', fossil: 'belemnites', lat: 49.31 }),
    ]);
    expect(sites).toHaveLength(1);
    expect(sites[0].fossils).toEqual(['ammonites', 'belemnites']);
    expect(sites[0].taxa).toContain('Belemnites');
  });

  it('fusionne PBDB et GBIF à moins de 250 m', () => {
    const sites = aggregateOccurrences([
      occ({ id: '1', groupKey: 'c1' }),
      occ({
        source: 'gbif',
        id: '99',
        lat: 49.3005,
        lon: -0.1005,
        reliability: 'haute',
        url: 'https://www.gbif.org/occurrence/99',
        license: 'CC0',
      }),
    ]);
    expect(sites).toHaveLength(1);
    expect(sites[0].sources).toEqual(['gbif', 'pbdb']);
    expect(sites[0].reliability).toBe('haute');
    expect(sites[0].refs.map((r) => r.source).sort()).toEqual(['gbif', 'pbdb']);
  });

  it('garde séparés deux sites éloignés', () => {
    const sites = aggregateOccurrences([occ({ id: '1' }), occ({ id: '2', lat: 49.4 })]);
    expect(sites).toHaveLength(2);
  });

  it('calcule l’intervalle d’âge du site', () => {
    const [s] = aggregateOccurrences([
      occ({ id: '1', maxMa: 184, minMa: 182, interval: 'Toarcian' }),
      occ({ id: '2', lat: 49.3001, maxMa: 190, minMa: 188, interval: 'Pliensbachian' }),
    ]);
    expect(s.maxMa).toBe(190);
    expect(s.minMa).toBe(182);
  });

  it('produit des identifiants stables', () => {
    const a = aggregateOccurrences([occ({ id: '1', groupKey: 'c1' }), occ({ id: '2', lat: 45 })]);
    const b = aggregateOccurrences([occ({ id: '2', lat: 45 }), occ({ id: '1', groupKey: 'c1' })]);
    expect(a.map((s) => s.id).sort()).toEqual(b.map((s) => s.id).sort());
  });
});

describe('fiabilité', () => {
  it('PBDB', () => {
    expect(pbdbReliability('outcrop', 'seconds', 'stated in text')).toBe('haute');
    expect(pbdbReliability('outcrop', 'minutes', 'based on political unit')).toBe('moyenne');
    expect(pbdbReliability('small collection', 'minutes', '')).toBe('moyenne');
    expect(pbdbReliability('basin', 'degrees', '')).toBe('faible');
  });

  it('GBIF', () => {
    expect(gbifReliability(250, 49.1234, -0.5678)).toBe('haute');
    expect(gbifReliability(5000, 49.1, -0.5)).toBe('moyenne');
    expect(gbifReliability(50000, 49.1, -0.5)).toBe('faible');
    expect(gbifReliability(undefined, 49.12, -0.56)).toBe('moyenne');
    expect(gbifReliability(undefined, 49, -0.5)).toBe('faible');
  });
});

describe('OpenStreetMap et accès', () => {
  it('classe les objets OSM', () => {
    expect(osmSiteType({ landuse: 'quarry' })).toBe('carriere');
    expect(osmSiteType({ 'disused:landuse': 'quarry' })).toBe('carriere_abandonnee');
    expect(osmSiteType({ landuse: 'quarry', disused: 'yes' })).toBe('carriere_abandonnee');
    expect(osmSiteType({ natural: 'cliff' })).toBe('falaise');
    expect(osmSiteType({ geological: 'palaeontological_site' })).toBe('paleo');
    expect(osmSiteType({ amenity: 'bench' })).toBeNull();
  });

  it('priorise la protection dans le conseil d’accès', () => {
    expect(accessibilityOf({ type: 'falaise', protectedArea: 'RNN de X' })).toMatch(/collecte interdite/);
    expect(accessibilityOf({ type: 'carriere' })).toMatch(/autorisation/);
    expect(accessibilityOf({ type: 'occurrence', osmAccess: 'private' })).toMatch(/privé/);
  });
});

describe('références compactées', () => {
  it('fait un aller-retour sans perte', () => {
    const urls: Array<[Parameters<typeof compactRefUrl>[0], string]> = [
      ['pbdb', 'https://paleobiodb.org/classic/basicCollectionSearch?collection_no=6036'],
      ['gbif', 'https://www.gbif.org/occurrence/4978671734'],
      ['osm', 'https://www.openstreetmap.org/way/123'],
      ['inpg', 'https://inpn.mnhn.fr/site/inpg/REU0000'],
    ];
    for (const [s, u] of urls) expect(expandRefUrl(s, compactRefUrl(s, u))).toBe(u);
    expect(compactRefUrl('gbif', 'https://www.gbif.org/occurrence/42')).toBe('42');
  });
});

describe('noms de taxons', () => {
  it('retire auteur et date', async () => {
    const { binomial } = await import('../src/lib/sites.ts');
    expect(binomial('Nucleolites clunicularis Lamarck, 1816')).toBe('Nucleolites clunicularis');
    expect(binomial('Nucleolites Lamarck, 1801')).toBe('Nucleolites');
    expect(binomial('')).toBe('');
  });
});
