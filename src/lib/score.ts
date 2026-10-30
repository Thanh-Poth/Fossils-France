import type { Fossil, GeoUnit, LithClass } from './types.ts';
import { normalize, hasStem } from './text.ts';
import { ENV_LABELS, LITH_LABELS } from './lithology.ts';
import { formatAge } from './stratigraphy.ts';

/** Affinité utilisée quand aucune roche n'est reconnue dans la légende. */
const UNKNOWN_LITH = 0.3;
/** Les formations superficielles ne contiennent que des fossiles remaniés. */
const SUPERFICIAL_FACTOR = 0.3;
const MENTION_BONUS = 25;
const MENTION_FLOOR = 55;
const EVIDENCE_PER_SITE = 5;
const EVIDENCE_MAX = 20;
const EVIDENCE_FLOOR = 50;

export interface ScoreResult {
  score: number;
  age: number;
  lith: number;
  env: number;
  kindFactor: number;
  mention: boolean;
  evidence: number;
  lines: string[];
}

/**
 * Part de l'intervalle d'âge de l'unité qui tombe dans les périodes de vie du fossile,
 * pondérée par l'abondance du fossile dans chaque période (0 à 1).
 */
export function ageFit(fossil: Fossil, unit: GeoUnit): number {
  if (!unit.age) return 0;
  const { base, top } = unit.age;
  const span = base - top;
  if (span <= 0) {
    const r = fossil.ranges.filter((x) => base <= x.from && base >= x.to);
    return r.length ? Math.max(...r.map((x) => x.weight)) : 0;
  }
  let acc = 0;
  for (const r of fossil.ranges) {
    const overlap = Math.min(base, r.from) - Math.max(top, r.to);
    if (overlap > 0) acc += (overlap / span) * r.weight;
  }
  return Math.min(1, acc);
}

export function lithFit(fossil: Fossil, liths: LithClass[]): { value: number; best: LithClass | null } {
  if (liths.length === 0) return { value: UNKNOWN_LITH, best: null };
  let best: LithClass | null = null;
  let value = 0;
  for (const l of liths) {
    const v = fossil.lith[l] ?? 0;
    if (v > value || best === null) {
      value = Math.max(value, v);
      best = l;
    }
  }
  return { value, best };
}

export function envFit(fossil: Fossil, unit: GeoUnit): number {
  const best = Math.max(fossil.env.marin, fossil.env.continental);
  switch (unit.env) {
    case 'marin':
      return fossil.env.marin;
    case 'continental':
      return fossil.env.continental;
    case 'mixte':
      return best * 0.9;
    default:
      return best * 0.7;
  }
}

export function mentionsFossil(fossil: Fossil, descr: string): boolean {
  const text = normalize(descr);
  return fossil.keywords.some((k) => (k.includes(' ') ? text.includes(k) : hasStem(text, k)));
}

const pct = (x: number) => `${Math.round(x * 100)} %`;

/**
 * Score de 0 à 100 d'une unité géologique pour un fossile.
 * score = 100 × âge × roche × milieu × facteur de type, puis bonus éventuels
 * (fossile cité dans la légende, occurrences connues dans l'unité).
 */
export function scoreUnit(fossil: Fossil, unit: GeoUnit, evidenceSites = 0): ScoreResult {
  const lines: string[] = [];
  const age = ageFit(fossil, unit);
  const lith = lithFit(fossil, unit.liths);
  const env = envFit(fossil, unit);
  let kindFactor = 1;
  if (unit.kind === 'magmatique' || unit.kind === 'metamorphique') kindFactor = 0;
  else if (unit.kind === 'superficiel') kindFactor = SUPERFICIAL_FACTOR;

  lines.push(`Âge : ${formatAge(unit.age)} → ${pct(age)} de compatibilité avec la période de vie des ${fossil.name.toLowerCase()}.`);
  lines.push(
    lith.best
      ? `Roche : ${LITH_LABELS[lith.best]} → affinité ${pct(lith.value)}.`
      : `Roche : non identifiée dans la légende → affinité par défaut ${pct(lith.value)}.`,
  );
  lines.push(`Milieu de dépôt : ${ENV_LABELS[unit.env]} → ${pct(env)}.`);
  if (kindFactor === 0) lines.push('Roche magmatique ou métamorphique : pas de fossiles attendus (score nul).');
  if (unit.kind === 'superficiel')
    lines.push(`Formation superficielle : fossiles seulement remaniés (× ${SUPERFICIAL_FACTOR}).`);

  let score = 100 * age * lith.value * env * kindFactor;
  // Les bonus ne contredisent jamais l'âge : une occurrence mal localisée dans des lœss quaternaires
  // ne rend pas ces lœss favorables aux ammonites. Âge inconnu : bonus accepté.
  const bonusAllowed = kindFactor > 0 && (unit.age === null || age > 0);
  // Formation superficielle : bonus ajouté sans plancher (fossiles seulement remaniés).
  const floor = (min: number) => (unit.kind === 'superficiel' ? 0 : min);
  const mention = bonusAllowed && mentionsFossil(fossil, unit.descr);
  if (mention) {
    score = Math.max(score + MENTION_BONUS, floor(MENTION_FLOOR));
    lines.push(`La légende de la carte cite ce type de fossile (+${MENTION_BONUS}${floor(MENTION_FLOOR) ? `, minimum ${MENTION_FLOOR}` : ''}).`);
  }
  let evidence = 0;
  if (evidenceSites > 0 && bonusAllowed) {
    evidence = Math.min(EVIDENCE_MAX, EVIDENCE_PER_SITE * evidenceSites);
    score = Math.max(score + evidence, floor(EVIDENCE_FLOOR));
    lines.push(
      `${evidenceSites} site${evidenceSites > 1 ? 's' : ''} avec ce fossile signalé${evidenceSites > 1 ? 's' : ''} dans cette formation (+${evidence}).`,
    );
  } else if (evidenceSites > 0 && kindFactor > 0) {
    lines.push("Des sites avec ce fossile sont signalés ici, mais l'âge du terrain affleurant est incompatible : localisation approximative ou fossiles venant d'une couche sous-jacente.");
  }
  score = Math.round(Math.max(0, Math.min(100, score)));
  return { score, age, lith: lith.value, env, kindFactor, mention, evidence, lines };
}

/** Libellé qualitatif d'un score. */
export function scoreLabel(score: number): string {
  if (score >= 75) return 'très favorable';
  if (score >= 50) return 'favorable';
  if (score >= 25) return 'peu favorable';
  if (score > 0) return 'très peu favorable';
  return 'défavorable';
}
