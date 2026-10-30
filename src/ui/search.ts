import { combobox } from './combobox.ts';
import { loadJson } from '../data.ts';
import { normalize } from '../lib/text.ts';

type Row = [name: string, dep: string, lat: number, lon: number, cp: string];

/** Recherche de commune entièrement locale : l'index est chargé depuis le site, rien n'est envoyé ailleurs. */
export function citySearch(onPick: (lon: number, lat: number) => void) {
  let rows: Row[] | null = null;
  let keys: string[] = [];
  let loading: Promise<void> | null = null;

  const ensure = () =>
    (loading ??= loadJson<Row[]>('communes.json').then((r) => {
      rows = r;
      keys = r.map((x) => normalize(x[0]).replace(/[-']/g, ' '));
    }));

  const box = combobox({
    id: 'city-input',
    label: 'Rechercher une ville',
    hideLabel: true,
    placeholder: 'Rechercher une ville ou un code postal',
    search: async (q) => {
      if (q.length < 2) return [];
      await ensure();
      const nq = normalize(q).replace(/[-']/g, ' ');
      const isCp = /^\d+$/.test(nq);
      const out = [];
      for (let i = 0; i < rows!.length && out.length < 8; i++) {
        const r = rows![i];
        if (isCp ? r[4].startsWith(nq) : keys[i].startsWith(nq)) out.push({ id: String(i), label: r[0], hint: `${r[1]}${r[4] ? ' · ' + r[4] : ''}` });
      }
      return out;
    },
    onSelect: (o) => {
      const r = rows![Number(o.id)];
      onPick(r[3], r[2]);
    },
  });
  box.input.setAttribute('type', 'search');
  box.input.addEventListener('focus', () => void ensure(), { once: true });
  return box.root;
}
