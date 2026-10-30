/** Rampe séquentielle (jaune → bleu, sans rouge : le rouge est réservé aux zones protégées). */
export const SCORE_STOPS: Array<[number, string]> = [
  [1, '#ffffcc'],
  [20, '#c7e9b4'],
  [35, '#7fcdbb'],
  [50, '#41b6c4'],
  [65, '#1d91c0'],
  [80, '#225ea8'],
  [100, '#0c2c84'],
];

export function scoreColor(score: number): string {
  let c = SCORE_STOPS[0][1];
  for (const [s, color] of SCORE_STOPS) if (score >= s) c = color;
  return c;
}

/** Couleur de texte lisible sur la couleur du score. */
export function scoreTextColor(score: number): string {
  return score >= 50 ? '#ffffff' : '#1f2421';
}

export const PROTECTED_COLOR = '#d62728';
