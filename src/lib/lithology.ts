import type { AgeRange, Env, GeoUnit, LithClass, UnitKind } from './types.ts';
import { normalize } from './text.ts';
import { ageFromDescription, ageFromNotation, periodOf } from './stratigraphy.ts';

export const LITH_LABELS: Record<LithClass, string> = {
  calcaire: 'calcaire',
  marne: 'marne',
  craie: 'craie',
  argile: 'argile',
  sable: 'sable',
  falun: 'falun',
  gres: 'grès',
  schiste: 'schiste',
  conglomerat: 'conglomérat',
  charbon: 'houille / lignite',
  evaporite: 'gypse / évaporite',
  dolomie: 'dolomie',
  tuf: 'tuf calcaire / travertin',
  silice: 'silex / meulière',
};

export const KIND_LABELS: Record<UnitKind, string> = {
  sedimentaire: 'roche sédimentaire',
  superficiel: 'formation superficielle (alluvions, colluvions, altérites…)',
  magmatique: 'roche magmatique',
  metamorphique: 'roche métamorphique',
  inconnu: 'type de roche non reconnu',
};

export const ENV_LABELS: Record<Env, string> = {
  marin: 'marin',
  continental: 'continental',
  mixte: 'marin et continental',
  inconnu: 'non précisé',
};

/** Expressions régulières appliquées au texte normalisé de la légende. */
const LITH_PATTERNS: Array<[LithClass, RegExp]> = [
  ['craie', /\bcraie|crayeu|tuffeau|tufeau/],
  ['falun', /falun/],
  ['marne', /marn/],
  ['calcaire', /calcair|calcarenit|oolit|lumachell|bioclast|micrit|recif|biostrom|bioherm|entroque|caillasse/],
  ['dolomie', /dolomi/],
  ['argile', /argil|glaise|kaolin|smectit/],
  ['sable', /\bsable|sablon|sableu|sablo|\bglauconie\b/],
  ['gres', /\bgres\b|\bgreseu|molasse|arkose|psammit|quartzite|grauwack/],
  ['schiste', /schist|pelit|ardois|siltit|shale|phtanit|lydienne|ampelit/],
  ['conglomerat', /conglomer|poudingue|breche|tillite|cailloutis/],
  ['charbon', /houill|charbon|lignit|anthracit|bitumin/],
  ['evaporite', /gypse|anhydrit|sel gemme|halite|evapori/],
  ['tuf', /travertin|tufs? calcaire|tufs? de source/],
  ['silice', /\bsilex|meuliere|silcret|chaille|jaspe|radiolarit|\bgaize|chert/],
];

const SUPERFICIAL_RE =
  /alluvion|colluvion|\blimon|loess|eboulis|moraine|glaciaire|\bdunes?\b|tourb|remblai|anthropique|depots? de pente|solifluxion|\bhead|grezes?|alterite|argiles? a silex|residuel|terrasse|cones? de dejection|epandage|colmatage|formations? superficielle|placage|remplissage|decalcification|biefs?\b|blocs residuels|sables eoliens/;

const MICASCHIST_RE = /micaschist\w*|schistes? cristallins?|schistes? satines?|schistes? metamorphiques?/g;

const METAMORPHIC_RE =
  /gneiss|micaschist|migmatit|amphibolit|eclogit|marbre|corneenne|metamorph|leptynit|granulit|anatex|mylonit|schistes? cristallin|ophiolit|prasinit|metabasit|metagran|metavolc|serpentin/;
const IGNEOUS_RE =
  /granit|granodiorit|diorit|gabbro|basalt|rhyolit|andesit|trachyt|phonolit|dolerit|monzonit|syenit|tonalit|pegmatit|aplit|porphyr|spilit|keratophyr|volcan|pyroclast|ignimbrit|\blaves?\b|scorie|cinerit|lamprophyr|kersantit|ophite|peridotit|plutoni|magmat|filons?\b|tufs? volcanique|vaugnerit|lherzolit|microgranit/;

const MARINE_RE =
  /marin|recif|falun|nummulit|lagun|littoral|plate-?forme|oolit|glauconi|ammonit|belemn|huitre|gryphe|exogyr|bryozoaire|orbitolin|rudiste|polypier|entroque|crinoid|echinid|oursin|brachiopod|trilobit|pelagique|turbidit|flysch|craie|tuffeau|neritique|bathyal|estuar|saumatre|deltai/;

// Les termes de formations superficielles (alluvions, colluvions…) sont volontairement absents :
// ils décrivent le dépôt récent, pas le milieu de la roche d'origine (« colluvions dérivées du Bathonien »).
const CONTINENTAL_RE =
  /lacustre|\blacs?\b|fluviatile|palustre|continental|houill|lignit|eolien|travertin|planorb|limnee|vegetaux|plantes/;

export function lithologiesOf(descr: string): LithClass[] {
  const text = normalize(descr);
  // Les micaschistes et schistes cristallins sont métamorphiques : on ne garde que les autres « schistes ».
  const sedimentaryText = text.replace(MICASCHIST_RE, '');
  const out: LithClass[] = [];
  for (const [cls, re] of LITH_PATTERNS) {
    if (re.test(cls === 'schiste' ? sedimentaryText : text)) out.push(cls);
  }
  return out;
}

export function environmentOf(descr: string): Env {
  const text = normalize(descr);
  const marine = MARINE_RE.test(text);
  const continental = CONTINENTAL_RE.test(text);
  if (marine && continental) return 'mixte';
  if (marine) return 'marin';
  if (continental) return 'continental';
  return 'inconnu';
}

export function kindOf(notation: string, descr: string, liths: LithClass[]): UnitKind {
  const text = normalize(descr);
  if (SUPERFICIAL_RE.test(text)) return 'superficiel';
  const meta = METAMORPHIC_RE.test(text);
  const igneous = IGNEOUS_RE.test(text);
  const sedimentary = liths.some((l) => l !== 'silice');
  if (meta && !/calcschiste/.test(text)) return 'metamorphique';
  if (igneous && !sedimentary) return 'magmatique';
  if (sedimentary) return 'sedimentaire';
  if (igneous) return 'magmatique';
  // Les notations en majuscule (F, C, OE, LP…) désignent les formations superficielles.
  if (/^[A-Z]/.test(notation.trim())) return 'superficiel';
  return 'inconnu';
}

const QUATERNARY: AgeRange = { base: 2.58, top: 0 };

/**
 * Concilie l'âge lu dans la légende et celui de la notation :
 * - s'ils se recouvrent, on garde leur intersection (le plus précis) ;
 * - sinon la notation l'emporte, car la légende peut citer le substrat
 *   (« faciès de bordure des écueils de grès paléozoïques », noté j2-3).
 * Les formations superficielles gardent l'âge de la légende (roche d'origine).
 */
export function reconcileAge(fromDescr: AgeRange | null, fromNotation: AgeRange | null, kind: UnitKind): AgeRange | null {
  if (kind === 'superficiel' || !fromNotation) return fromDescr;
  if (!fromDescr) return fromNotation;
  const base = Math.min(fromDescr.base, fromNotation.base);
  const top = Math.max(fromDescr.top, fromNotation.top);
  return base > top ? { base, top } : fromNotation;
}

/** Interprète une ligne de légende BRGM (notation + description) en unité géologique. */
export function interpretUnit(notation: string, descr: string): GeoUnit {
  const liths = lithologiesOf(descr);
  const kind = kindOf(notation, descr, liths);
  let age = reconcileAge(ageFromDescription(descr), ageFromNotation(notation), kind);
  // Notation en majuscule sans datation : dépôt récent (Quaternaire).
  if (!age && (kind === 'superficiel' || /^[A-Z]/.test(notation.trim()))) age = QUATERNARY;
  return {
    notation: notation.trim(),
    descr: descr.trim(),
    age,
    period: periodOf(age),
    liths,
    env: environmentOf(descr),
    kind,
  };
}
