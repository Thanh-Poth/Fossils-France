import { describe, expect, it } from 'vitest';
import { ageFit, mentionsFossil, scoreLabel, scoreUnit } from '../src/lib/score.ts';
import { interpretUnit } from '../src/lib/lithology.ts';
import { FOSSIL_BY_ID, FOSSILS } from '../src/lib/fossils.ts';

const ammonites = FOSSIL_BY_ID.ammonites;
const trilobites = FOSSIL_BY_ID.trilobites;
const requins = FOSSIL_BY_ID.requins;

describe('score des zones', () => {
  it('est élevé pour des marnes marines du Callovien et les ammonites', () => {
    const unit = interpretUnit('j4', 'Marnes marines du Callovien');
    const r = scoreUnit(ammonites, unit);
    expect(r.score).toBe(100);
    expect(r.lines.length).toBeGreaterThanOrEqual(3);
  });

  it('est nul pour un granite', () => {
    const r = scoreUnit(ammonites, interpretUnit('γ', 'Granite porphyroïde (hercynien)'));
    expect(r.score).toBe(0);
    expect(r.lines.join(' ')).toMatch(/magmatique/);
  });

  it("est nul hors de la période de vie du fossile", () => {
    expect(scoreUnit(trilobites, interpretUnit('j4', 'Marnes du Callovien')).score).toBe(0);
    expect(scoreUnit(ammonites, interpretUnit('m3', 'Faluns marins du Langhien')).score).toBe(0);
  });

  it('réduit fortement les formations superficielles', () => {
    const bedrock = scoreUnit(ammonites, interpretUnit('j3', 'Calcaires marins du Bathonien')).score;
    const colluvium = scoreUnit(ammonites, interpretUnit('Cj3', 'Colluvions dérivées des calcaires du Bathonien')).score;
    expect(colluvium).toBeLessThan(bedrock / 2);
    expect(colluvium).toBeGreaterThan(0);
  });

  it('favorise les faluns pour les dents de requin', () => {
    const r = scoreUnit(requins, interpretUnit('m3-4', 'Faluns de Touraine'));
    expect(r.score).toBeGreaterThanOrEqual(90);
  });

  it('ajoute un bonus quand la légende cite le fossile', () => {
    const plain = scoreUnit(ammonites, interpretUnit('c1', 'Calcaires du Cénomanien'));
    const cited = scoreUnit(ammonites, interpretUnit('c1', 'Calcaires à ammonites du Cénomanien'));
    expect(cited.mention).toBe(true);
    expect(cited.score).toBeGreaterThan(plain.score);
  });

  it('ajoute un bonus plafonné pour les occurrences connues', () => {
    const unit = interpretUnit('c3', 'Sables du Coniacien');
    const base = scoreUnit(ammonites, unit).score;
    const one = scoreUnit(ammonites, unit, 1).score;
    const many = scoreUnit(ammonites, unit, 50).score;
    expect(one).toBeGreaterThanOrEqual(Math.max(base + 5, 50));
    expect(many - base).toBeLessThanOrEqual(Math.max(20, 50 - base));
  });

  it("n'accorde pas de bonus d'occurrence à une roche magmatique", () => {
    expect(scoreUnit(ammonites, interpretUnit('β', 'Basaltes'), 10).score).toBe(0);
  });

  it("n'accorde pas de bonus quand l'âge est incompatible (occurrence mal localisée)", () => {
    const loess = interpretUnit('OEy', 'Loess weichséliens non carbonatés');
    const r = scoreUnit(ammonites, loess, 4);
    expect(r.score).toBe(0);
    expect(r.lines.join(' ')).toMatch(/incompatible/);
  });

  it('ajoute le bonus sans plancher aux formations superficielles', () => {
    const colluvium = interpretUnit('Cj4', 'Colluvions dérivées des marnes calloviennes');
    const base = scoreUnit(ammonites, colluvium).score;
    const withEvidence = scoreUnit(ammonites, colluvium, 1).score;
    expect(withEvidence).toBe(base + 5);
    expect(withEvidence).toBeLessThan(50);
  });

  it("garde le bonus de légende quand l'âge est inconnu", () => {
    const r = scoreUnit(ammonites, interpretUnit('?', 'Marnes à ammonites'));
    expect(r.mention).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(55);
  });

  it('reste entre 0 et 100 pour tous les fossiles', () => {
    const units = [
      interpretUnit('j4', 'Marnes à ammonites du Callovien'),
      interpretUnit('h5', 'Schistes houillers à plantes du Stéphanien'),
      interpretUnit('e5', 'Calcaire grossier à nummulites du Lutétien'),
      interpretUnit('Fz', 'Alluvions récentes'),
      interpretUnit('?', 'Formation indéterminée'),
    ];
    for (const f of FOSSILS)
      for (const u of units) {
        const s = scoreUnit(f, u, 3).score;
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
        expect(Number.isInteger(s)).toBe(true);
      }
  });
});

describe('fonctions élémentaires', () => {
  it("ageFit vaut la part pondérée de l'intervalle", () => {
    // Moitié Jurassique terminal (poids 1), moitié Crétacé basal (poids 0,95)
    expect(ageFit(ammonites, interpretUnit('', 'Tithonien et Berriasien'))).toBeCloseTo(
      (4.2 * 1 + 5.2 * 0.95) / 9.4,
      3,
    );
  });

  it('détecte la mention du fossile', () => {
    expect(mentionsFossil(ammonites, 'Marnes à Ammonites')).toBe(true);
    expect(mentionsFossil(ammonites, 'Marnes grises')).toBe(false);
  });

  it('donne un libellé', () => {
    expect(scoreLabel(80)).toBe('très favorable');
    expect(scoreLabel(0)).toBe('défavorable');
  });
});
