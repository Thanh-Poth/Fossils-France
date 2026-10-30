/** Minuscules, sans accents ni ligatures : base commune à toutes les recherches de mots-clés. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vrai si un mot du texte normalisé commence par `stem` (le radical couvre pluriels et adjectifs). */
export function hasStem(normalized: string, stem: string): boolean {
  const re = new RegExp(`(^|[^a-z])${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  return re.test(normalized);
}
