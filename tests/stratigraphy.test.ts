import { describe, expect, it } from 'vitest';
import { ageFromDescription, ageFromNotation, formatAge, overlaps, periodOf } from '../src/lib/stratigraphy.ts';
import { environmentOf, interpretUnit, kindOf, lithologiesOf } from '../src/lib/lithology.ts';

describe('âge depuis la légende', () => {
  it('reconnaît un étage', () => {
    expect(ageFromDescription('Callovien indifférencié')).toEqual({ base: 165.3, top: 161.5 });
  });

  it('reconnaît les adjectifs (cénomanienne, calloviennes)', () => {
    expect(ageFromDescription('Altérite de craie cénomanienne')).toEqual({ base: 100.5, top: 93.9 });
    expect(ageFromDescription('Colluvions dérivées des marnes calloviennes')).toEqual({ base: 165.3, top: 161.5 });
  });

  it("fait l'enveloppe de plusieurs étages", () => {
    expect(ageFromDescription('Calcaires du Bathonien et du Callovien')).toEqual({ base: 168.2, top: 161.5 });
  });

  it('préfère un étage précis au terme générique qui le contient', () => {
    expect(ageFromDescription('Calcaire de Caen (Bathonien, Jurassique moyen)')).toEqual({ base: 168.2, top: 165.3 });
  });

  it('gère les qualificatifs inférieur/moyen/supérieur', () => {
    expect(ageFromDescription('Calcaires du Jurassique supérieur')).toEqual({ base: 161.5, top: 145 });
    expect(ageFromDescription('Grès du Crétacé inférieur')).toEqual({ base: 145, top: 100.5 });
  });

  it("ne confond pas Éocène et Paléocène", () => {
    expect(ageFromDescription('Sables du Paléocène')).toEqual({ base: 66, top: 56 });
  });

  it('renvoie null sans mot de datation', () => {
    expect(ageFromDescription('Faluns blancs à bryozoaires')).toBeNull();
  });
});

describe('âge depuis la notation BRGM', () => {
  it('lit lettre + chiffre', () => {
    expect(ageFromNotation('j4')).toEqual({ base: 165.3, top: 161.5 });
    expect(ageFromNotation('c1')).toEqual({ base: 100.5, top: 93.9 });
  });

  it('lit les intervalles', () => {
    expect(ageFromNotation('m3-4')).toEqual({ base: 15.98, top: 11.63 });
    expect(ageFromNotation('n5-c1')).toEqual({ base: 121.4, top: 93.9 });
  });

  it('ignore les notations de formations superficielles', () => {
    expect(ageFromNotation('Fz')).toBeNull();
    expect(ageFromNotation('OEy')).toBeNull();
  });
});

describe('périodes', () => {
  it('rattache un intervalle à sa période', () => {
    expect(periodOf({ base: 165.3, top: 161.5 })).toBe('jurassique');
    expect(periodOf({ base: 15.98, top: 11.63 })).toBe('neogene');
    expect(periodOf(null)).toBeNull();
  });

  it('teste le recouvrement', () => {
    expect(overlaps({ base: 170, top: 160 }, { base: 201.4, top: 145 })).toBe(true);
    expect(overlaps({ base: 145, top: 100 }, { base: 201.4, top: 145 })).toBe(false);
  });

  it('formate un âge', () => {
    expect(formatAge({ base: 165.3, top: 161.5 })).toBe('Jurassique, 165 à 162 Ma');
    expect(formatAge(null)).toBe('âge inconnu');
  });
});

describe('lithologie, milieu et type de roche', () => {
  it('reconnaît plusieurs roches', () => {
    expect(lithologiesOf('Calcaires et marnes à ammonites')).toEqual(['marne', 'calcaire']);
    expect(lithologiesOf('Grès armoricain')).toEqual(['gres']);
    expect(lithologiesOf('Grèzes litées')).toEqual([]);
  });

  it('ne classe pas les micaschistes en schistes sédimentaires', () => {
    expect(lithologiesOf('Micaschistes à deux micas')).toEqual([]);
    expect(lithologiesOf('Schistes ardoisiers à trilobites')).toEqual(['schiste']);
  });

  it('déduit le milieu', () => {
    expect(environmentOf('Faluns à bryozoaires')).toBe('marin');
    expect(environmentOf('Calcaires lacustres à planorbes')).toBe('continental');
    expect(environmentOf('Calcaires gris')).toBe('inconnu');
  });

  it('distingue les types de roches', () => {
    expect(kindOf('Fz', 'Alluvions récentes', [])).toBe('superficiel');
    expect(kindOf('γ', 'Granites', [])).toBe('magmatique');
    expect(kindOf('ζ', 'Gneiss œillés', [])).toBe('metamorphique');
    expect(kindOf('j3', 'Calcaire de Caen', ['calcaire'])).toBe('sedimentaire');
  });

  it('interprète une unité complète', () => {
    const u = interpretUnit('m3-4', 'Faluns blancs à bryozoaires');
    expect(u.age).toEqual({ base: 15.98, top: 11.63 });
    expect(u.period).toBe('neogene');
    expect(u.liths).toEqual(['falun']);
    expect(u.env).toBe('marin');
    expect(u.kind).toBe('sedimentaire');
  });

  it("donne l'âge quaternaire aux formations superficielles non datées", () => {
    const u = interpretUnit('C', 'Colluvions indifférenciées');
    expect(u.kind).toBe('superficiel');
    expect(u.period).toBe('quaternaire');
  });

  it("garde l'âge du substrat pour les colluvions qui en dérivent", () => {
    const u = interpretUnit('Cj3', 'Colluvions dérivées du Bathonien');
    expect(u.kind).toBe('superficiel');
    expect(u.period).toBe('jurassique');
  });
});

describe('limites de périodes', () => {
  it("rattache un âge commençant pile à une limite à la période la plus récente", () => {
    expect(formatAge({ base: 201.4, top: 145 })).toBe('Jurassique, 201 à 145 Ma');
  });
});
