import type { AgeRange, PeriodId } from './types.ts';
import { hasStem, normalize } from './text.ts';

export interface Period {
  id: PeriodId;
  name: string;
  base: number;
  top: number;
  /** Couleur de la Commission internationale de stratigraphie. */
  color: string;
}

/** Périodes géologiques (âges ICS, en Ma). */
export const PERIODS: Period[] = [
  { id: 'precambrien', name: 'Précambrien', base: 2500, top: 538.8, color: '#F73563' },
  { id: 'cambrien', name: 'Cambrien', base: 538.8, top: 485.4, color: '#7FA056' },
  { id: 'ordovicien', name: 'Ordovicien', base: 485.4, top: 443.8, color: '#009270' },
  { id: 'silurien', name: 'Silurien', base: 443.8, top: 419.2, color: '#B3E1B6' },
  { id: 'devonien', name: 'Dévonien', base: 419.2, top: 358.9, color: '#CB8C37' },
  { id: 'carbonifere', name: 'Carbonifère', base: 358.9, top: 298.9, color: '#67A599' },
  { id: 'permien', name: 'Permien', base: 298.9, top: 251.9, color: '#F04028' },
  { id: 'trias', name: 'Trias', base: 251.9, top: 201.4, color: '#812B92' },
  { id: 'jurassique', name: 'Jurassique', base: 201.4, top: 145, color: '#34B2C9' },
  { id: 'cretace', name: 'Crétacé', base: 145, top: 66, color: '#7FC64E' },
  { id: 'paleogene', name: 'Paléogène', base: 66, top: 23.03, color: '#FD9A52' },
  { id: 'neogene', name: 'Néogène', base: 23.03, top: 2.58, color: '#FFE619' },
  { id: 'quaternaire', name: 'Quaternaire', base: 2.58, top: 0, color: '#F9F97F' },
];

export const PERIOD_BY_ID: Record<PeriodId, Period> = Object.fromEntries(
  PERIODS.map((p) => [p.id, p]),
) as Record<PeriodId, Period>;

/**
 * Étages, sous-étages régionaux et autres termes d'âge employés dans les légendes BRGM.
 * Radical normalisé (sans accents) → [base, top] en Ma.
 */
const STAGES: Array<[string, number, number]> = [
  // Quaternaire
  ['holocene', 0.0117, 0],
  ['actuel', 0.0117, 0],
  ['pleistocene', 2.58, 0.0117],
  ['weichselien', 0.115, 0.0117],
  ['wurm', 0.115, 0.0117],
  ['eemien', 0.13, 0.115],
  ['saalien', 0.35, 0.13],
  ['riss', 0.35, 0.13],
  ['holsteinien', 0.4, 0.35],
  ['elsterien', 0.48, 0.4],
  ['mindel', 0.48, 0.4],
  ['cromerien', 0.86, 0.48],
  ['villafranchien', 3.6, 0.78],
  ['quaternaire', 2.58, 0],
  // Néogène
  ['pliocene', 5.333, 2.58],
  ['zancleen', 5.333, 3.6],
  ['plaisancien', 3.6, 2.58],
  ['astien', 3.6, 2.58],
  ['redonien', 7.2, 2.58],
  ['miocene', 23.03, 5.333],
  ['aquitanien', 23.03, 20.44],
  ['burdigalien', 20.44, 15.98],
  ['vindobonien', 15.98, 7.246],
  ['helvetien', 15.98, 11.63],
  ['langhien', 15.98, 13.82],
  ['serravallien', 13.82, 11.63],
  ['tortonien', 11.63, 7.246],
  ['messinien', 7.246, 5.333],
  ['neogene', 23.03, 2.58],
  // Paléogène
  ['oligocene', 33.9, 23.03],
  ['rupelien', 33.9, 27.82],
  ['stampien', 33.9, 27.82],
  ['sannoisien', 33.9, 31],
  ['chattien', 27.82, 23.03],
  ['eocene', 56, 33.9],
  ['ypresien', 56, 47.8],
  ['sparnacien', 56, 53],
  ['cuisien', 53, 47.8],
  ['lutetien', 47.8, 41.2],
  ['bartonien', 41.2, 37.71],
  ['auversien', 41.2, 39],
  ['marinesien', 39, 37.71],
  ['ludien', 37.71, 33.9],
  ['priabonien', 37.71, 33.9],
  ['paleocene', 66, 56],
  ['danien', 66, 61.6],
  ['montien', 62, 60],
  ['selandien', 61.6, 59.2],
  ['thanetien', 59.2, 56],
  ['landenien', 59.2, 53],
  ['paleogene', 66, 23.03],
  ['tertiaire', 66, 2.58],
  ['cenozoique', 66, 0],
  // Crétacé
  ['berriasien', 145, 139.8],
  ['valanginien', 139.8, 132.6],
  ['hauterivien', 132.6, 125.77],
  ['neocomien', 145, 125.77],
  ['barremien', 125.77, 121.4],
  ['urgonien', 129, 113],
  ['bedoulien', 121.4, 117],
  ['gargasien', 117, 113],
  ['aptien', 121.4, 113],
  ['albien', 113, 100.5],
  ['vraconien', 102, 100.5],
  ['cenomanien', 100.5, 93.9],
  ['turonien', 93.9, 89.8],
  ['ligerien', 93.9, 91.5],
  ['angoumien', 91.5, 89.8],
  ['coniacien', 89.8, 86.3],
  ['santonien', 86.3, 83.6],
  ['senonien', 89.8, 66],
  ['campanien', 83.6, 72.1],
  ['maastrichtien', 72.1, 66],
  ['cretace', 145, 66],
  ['cretacique', 145, 66],
  // Jurassique
  ['hettangien', 201.4, 199.5],
  ['sinemurien', 199.5, 192.9],
  ['lotharingien', 195, 192.9],
  ['pliensbachien', 192.9, 184.2],
  ['carixien', 192.9, 188],
  ['domerien', 188, 184.2],
  ['toarcien', 184.2, 174.7],
  ['lias', 201.4, 174.7],
  ['aalenien', 174.7, 170.9],
  ['bajocien', 170.9, 168.2],
  ['bathonien', 168.2, 165.3],
  ['dogger', 174.7, 161.5],
  ['callovien', 165.3, 161.5],
  ['oxfordien', 161.5, 154.8],
  ['argovien', 160, 157],
  ['rauracien', 157, 155],
  ['sequanien', 156, 154.8],
  ['lusitanien', 161.5, 154.8],
  ['kimmeridgien', 154.8, 149.2],
  ['portlandien', 149.2, 145],
  ['tithonien', 149.2, 145],
  ['purbeckien', 146, 143],
  ['malm', 161.5, 145],
  ['jurassique', 201.4, 145],
  // Trias
  ['rhetien', 208.5, 201.4],
  ['norien', 227, 208.5],
  ['carnien', 237, 227],
  ['ladinien', 242, 237],
  ['anisien', 247.2, 242],
  ['scythien', 251.9, 247.2],
  ['keuper', 237, 201.4],
  ['muschelkalk', 247.2, 237],
  ['buntsandstein', 251.9, 247.2],
  ['trias', 251.9, 201.4],
  ['mesozoique', 251.9, 66],
  ['secondaire', 251.9, 66],
  // Paléozoïque
  ['thuringien', 260, 251.9],
  ['saxonien', 290, 260],
  ['autunien', 298.9, 290],
  ['permien', 298.9, 251.9],
  ['stephanien', 307, 298.9],
  ['westphalien', 315, 307],
  ['namurien', 330.9, 315],
  ['houiller', 323.2, 298.9],
  ['visee', 346.7, 330.9],
  ['tournaisien', 358.9, 346.7],
  ['dinantien', 358.9, 330.9],
  ['carbonifere', 358.9, 298.9],
  ['famennien', 372.2, 358.9],
  ['frasnien', 382.7, 372.2],
  ['givetien', 387.7, 382.7],
  ['eifelien', 393.3, 387.7],
  ['couvinien', 393.3, 387.7],
  ['emsien', 407.6, 393.3],
  ['coblencien', 410.8, 393.3],
  ['praguien', 410.8, 407.6],
  ['siegenien', 410.8, 407.6],
  ['lochkovien', 419.2, 410.8],
  ['gedinnien', 419.2, 410.8],
  ['devonien', 419.2, 358.9],
  ['pridoli', 423, 419.2],
  ['ludlow', 427.4, 423],
  ['wenlock', 433.4, 427.4],
  ['llandovery', 443.8, 433.4],
  ['silurien', 443.8, 419.2],
  ['ashgill', 450, 443.8],
  ['caradoc', 458, 450],
  ['llandeilo', 461, 458],
  ['llanvirn', 467, 458],
  ['arenig', 478, 467],
  ['tremadoc', 485.4, 477.7],
  ['ordovicien', 485.4, 443.8],
  ['cambrien', 538.8, 485.4],
  ['paleozoique', 538.8, 251.9],
  ['primaire', 538.8, 251.9],
  ['hercynien', 360, 290],
  ['varisque', 360, 290],
  // Précambrien
  ['brioverien', 670, 538.8],
  ['cadomien', 620, 540],
  ['proterozoique', 2500, 538.8],
  ['precambrien', 2500, 538.8],
];

/** Subdivisions « inférieur / moyen / supérieur » des périodes et époques. */
const QUALIFIED: Record<string, Record<'inf' | 'moy' | 'sup', [number, number]>> = {
  jurassique: { inf: [201.4, 174.7], moy: [174.7, 161.5], sup: [161.5, 145] },
  cretace: { inf: [145, 100.5], moy: [113, 93.9], sup: [100.5, 66] },
  trias: { inf: [251.9, 247.2], moy: [247.2, 237], sup: [237, 201.4] },
  devonien: { inf: [419.2, 393.3], moy: [393.3, 382.7], sup: [382.7, 358.9] },
  carbonifere: { inf: [358.9, 323.2], moy: [340, 315], sup: [323.2, 298.9] },
  permien: { inf: [298.9, 273], moy: [273, 259], sup: [259, 251.9] },
  ordovicien: { inf: [485.4, 470], moy: [470, 458.4], sup: [458.4, 443.8] },
  silurien: { inf: [443.8, 433.4], moy: [433.4, 427.4], sup: [427.4, 419.2] },
  cambrien: { inf: [538.8, 509], moy: [509, 497], sup: [497, 485.4] },
  eocene: { inf: [56, 47.8], moy: [47.8, 37.71], sup: [37.71, 33.9] },
  oligocene: { inf: [33.9, 27.82], moy: [30, 26], sup: [27.82, 23.03] },
  miocene: { inf: [23.03, 15.98], moy: [15.98, 11.63], sup: [11.63, 5.333] },
  pliocene: { inf: [5.333, 3.6], moy: [4, 3], sup: [3.6, 2.58] },
  pleistocene: { inf: [2.58, 0.774], moy: [0.774, 0.129], sup: [0.129, 0.0117] },
  lias: { inf: [201.4, 192.9], moy: [192.9, 184.2], sup: [184.2, 174.7] },
};

const QUALIFIER_RE =
  /(jurassique|cretace|trias|devonien|carbonifere|permien|ordovicien|silurien|cambrien|eocene|oligocene|miocene|pliocene|pleistocene|lias)s?\s+(inferieur|moyen|superieur|basal|terminal)/g;

function qualifierKey(q: string): 'inf' | 'moy' | 'sup' {
  if (q === 'inferieur' || q === 'basal') return 'inf';
  if (q === 'moyen') return 'moy';
  return 'sup';
}

/** Tables de notation BRGM : lettre → étages successifs (indice = chiffre - 1). */
const NOTATION: Record<string, { all: [number, number]; digits: Array<[number, number]> }> = {
  l: {
    all: [201.4, 174.7],
    digits: [
      [201.4, 199.5],
      [199.5, 192.9],
      [195, 192.9],
      [192.9, 188],
      [188, 184.2],
      [184.2, 179],
      [184.2, 179],
      [180, 174.7],
      [178, 174.7],
    ],
  },
  j: {
    all: [174.7, 145],
    digits: [
      [174.7, 170.9],
      [170.9, 168.2],
      [168.2, 165.3],
      [165.3, 161.5],
      [161.5, 154.8],
      [161.5, 149.2],
      [154.8, 149.2],
      [149.2, 145],
      [149.2, 145],
    ],
  },
  n: {
    all: [145, 100.5],
    digits: [
      [145, 139.8],
      [139.8, 132.6],
      [132.6, 125.77],
      [125.77, 121.4],
      [121.4, 113],
      [113, 100.5],
      [102, 100.5],
    ],
  },
  c: {
    all: [100.5, 66],
    digits: [
      [100.5, 93.9],
      [93.9, 89.8],
      [89.8, 86.3],
      [86.3, 83.6],
      [83.6, 72.1],
      [72.1, 66],
    ],
  },
  e: {
    all: [66, 33.9],
    digits: [
      [66, 61.6],
      [61.6, 56],
      [56, 53],
      [53, 47.8],
      [47.8, 41.2],
      [41.2, 37.71],
      [37.71, 33.9],
    ],
  },
  g: { all: [33.9, 23.03], digits: [[33.9, 27.82], [27.82, 23.03]] },
  m: {
    all: [23.03, 5.333],
    digits: [
      [23.03, 20.44],
      [20.44, 15.98],
      [15.98, 13.82],
      [13.82, 11.63],
      [11.63, 7.246],
      [7.246, 5.333],
    ],
  },
  p: { all: [5.333, 2.58], digits: [[5.333, 3.6], [3.6, 2.58], [2.58, 1.8]] },
  t: {
    all: [251.9, 201.4],
    digits: [
      [251.9, 247.2],
      [247.2, 237],
      [237, 227],
      [237, 227],
      [227, 208.5],
      [227, 208.5],
      [227, 208.5],
      [208.5, 201.4],
      [208.5, 201.4],
    ],
  },
  r: { all: [298.9, 251.9], digits: [[298.9, 290], [290, 260], [260, 251.9]] },
  h: {
    all: [358.9, 298.9],
    digits: [
      [358.9, 346.7],
      [346.7, 330.9],
      [330.9, 315],
      [315, 307],
      [307, 298.9],
    ],
  },
  d: {
    all: [419.2, 358.9],
    digits: [
      [419.2, 410.8],
      [410.8, 407.6],
      [407.6, 393.3],
      [393.3, 387.7],
      [387.7, 382.7],
      [382.7, 372.2],
      [372.2, 358.9],
    ],
  },
  s: { all: [443.8, 419.2], digits: [] },
  o: { all: [485.4, 443.8], digits: [] },
  k: { all: [538.8, 485.4], digits: [] },
  b: { all: [670, 538.8], digits: [] },
};

function envelope(ranges: Array<[number, number]>): AgeRange | null {
  if (ranges.length === 0) return null;
  let base = -Infinity;
  let top = Infinity;
  for (const [b, t] of ranges) {
    base = Math.max(base, b);
    top = Math.min(top, t);
  }
  return { base, top };
}

/** Âge déduit des mots de la légende (étages, périodes, qualificatifs). */
export function ageFromDescription(descr: string): AgeRange | null {
  const text = normalize(descr);
  const found: Array<[number, number]> = [];
  const qualifiedPeriods = new Set<string>();
  for (const m of text.matchAll(QUALIFIER_RE)) {
    const table = QUALIFIED[m[1]];
    if (table) {
      found.push(table[qualifierKey(m[2])]);
      qualifiedPeriods.add(m[1]);
    }
  }
  for (const [stem, base, top] of STAGES) {
    if (qualifiedPeriods.has(stem)) continue;
    if (hasStem(text, stem)) found.push([base, top]);
  }
  if (found.length === 0) return null;
  // Un terme précis (étage) l'emporte sur un terme générique qui le contient
  // (« Bathonien, Jurassique moyen » → Bathonien).
  const specific = found.filter(
    ([b, t]) => !found.some(([b2, t2]) => (b2 < b || t2 > t) && b2 <= b && t2 >= t && (b2 !== b || t2 !== t)),
  );
  return envelope(specific.length > 0 ? specific : found);
}

const NOTATION_RE = /^([ljncegmptrhdsokb])(\d)?[a-z]{0,2}(?:\s*-\s*([ljncegmptrhdsokb])?(\d))?/;

/** Âge déduit de la notation BRGM (j4, c1-2, m3-4…) ; null si elle n'est pas reconnue. */
export function ageFromNotation(notation: string): AgeRange | null {
  const n = notation.trim();
  const m = NOTATION_RE.exec(n);
  if (!m) return null;
  const first = NOTATION[m[1]];
  const pick = (letter: string, digit: string | undefined): [number, number] => {
    const table = NOTATION[letter];
    if (digit) {
      const d = table.digits[Number(digit) - 1];
      if (d) return d;
    }
    return table.all;
  };
  const parts: Array<[number, number]> = [pick(m[1], m[2])];
  if (m[4]) parts.push(pick(m[3] ?? m[1], m[4]));
  return first ? envelope(parts) : null;
}

/** Période qui contient le milieu de l'intervalle. */
export function periodOf(age: AgeRange | null): PeriodId | null {
  if (!age) return null;
  const mid = (age.base + age.top) / 2;
  const p = PERIODS.find((x) => mid <= x.base && mid >= x.top);
  return p ? p.id : null;
}

/** Vrai si les deux intervalles se recouvrent (au moins partiellement). */
export function overlaps(a: AgeRange, b: AgeRange): boolean {
  return a.base > b.top && a.top < b.base;
}

const EN_PERIODS: Record<string, string> = {
  cambrian: 'Cambrien',
  ordovician: 'Ordovicien',
  silurian: 'Silurien',
  devonian: 'Dévonien',
  carboniferous: 'Carbonifère',
  mississippian: 'Carbonifère inférieur',
  pennsylvanian: 'Carbonifère supérieur',
  permian: 'Permien',
  triassic: 'Trias',
  jurassic: 'Jurassique',
  cretaceous: 'Crétacé',
  paleogene: 'Paléogène',
  palaeogene: 'Paléogène',
  neogene: 'Néogène',
  quaternary: 'Quaternaire',
  tertiary: 'Tertiaire',
  paleocene: 'Paléocène',
  eocene: 'Éocène',
  oligocene: 'Oligocène',
  miocene: 'Miocène',
  pliocene: 'Pliocène',
  pleistocene: 'Pléistocène',
  holocene: 'Holocène',
  lias: 'Lias',
  dogger: 'Dogger',
  malm: 'Malm',
};

/**
 * Traduit un intervalle stratigraphique anglais (PBDB, GBIF) en français :
 * « Toarcian » → « Toarcien », « Lower Jurassic » → « Jurassique inférieur ».
 */
export function frenchInterval(name: string): string {
  const s = name.trim();
  const m = /^(early|lower|middle|late|upper)\s+(.+)$/i.exec(s);
  if (m) {
    const q = /early|lower/i.test(m[1]) ? 'inférieur' : /middle/i.test(m[1]) ? 'moyen' : 'supérieur';
    return `${frenchInterval(m[2])} ${q}`;
  }
  const known = EN_PERIODS[s.toLowerCase()];
  if (known) return known;
  // Étages : suffixe anglais -ian → français -ien (Toarcian → Toarcien).
  return s.replace(/ian\b/g, 'ien');
}

/** Âge (Ma) d'un intervalle anglais, via le dictionnaire des étages. */
export function ageOfEnglishInterval(name: string | undefined): AgeRange | null {
  return name ? ageFromDescription(frenchInterval(name)) : null;
}

/** Libellé lisible d'un intervalle d'âge. */
export function formatAge(age: AgeRange | null): string {
  if (!age) return 'âge inconnu';
  const f = (x: number) => (x >= 10 ? Math.round(x).toString() : x.toLocaleString('fr-FR', { maximumFractionDigits: 2 }));
  // Décalage infime : un âge qui commence pile à une limite (201,4 Ma) appartient à la période la plus récente.
  const eps = Math.min(0.001, (age.base - age.top) / 2);
  const pb = periodOf({ base: age.base - eps, top: age.base - eps });
  const pt = periodOf({ base: age.top + eps, top: age.top + eps });
  const names = pb && pt && pb !== pt ? `${PERIOD_BY_ID[pb].name} → ${PERIOD_BY_ID[pt].name}` : pb ? PERIOD_BY_ID[pb].name : '';
  return `${names}${names ? ', ' : ''}${f(age.base)} à ${f(age.top)} Ma`;
}
