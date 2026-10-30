import type { Fossil } from '../lib/types.ts';
import { PERIODS } from '../lib/stratigraphy.ts';

const NS = 'http://www.w3.org/2000/svg';
const START = 560; // Ma, un peu avant le Cambrien
const W = 600;
const H = 88;
const PAD = 6;

const ABBR: Record<string, string> = {
  precambrien: 'Pc',
  cambrien: 'Cm',
  ordovicien: 'O',
  silurien: 'S',
  devonien: 'D',
  carbonifere: 'C',
  permien: 'P',
  trias: 'T',
  jurassique: 'J',
  cretace: 'K',
  paleogene: 'Pg',
  neogene: 'N',
  quaternaire: 'Q',
};

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

const x = (ma: number) => PAD + ((START - Math.min(ma, START)) / START) * (W - 2 * PAD);

/** Frise chronologique : périodes géologiques et intervalles d'abondance du fossile. */
export function timeline(fossil: Fossil): SVGSVGElement {
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-labelledby': 'tl-title tl-desc' });
  const title = el('title', { id: 'tl-title' });
  title.textContent = `Frise chronologique des ${fossil.name.toLowerCase()}`;
  const desc = el('desc', { id: 'tl-desc' });
  desc.textContent = fossil.periodText;
  svg.append(title, desc);

  for (const p of PERIODS) {
    const x1 = x(p.base);
    const x2 = x(p.top);
    const g = el('g', {});
    const rect = el('rect', { x: x1, y: 34, width: Math.max(1, x2 - x1), height: 22, fill: p.color });
    const t = el('title', {});
    t.textContent = `${p.name} (${p.base >= 1000 ? '> 539' : p.base} à ${p.top} Ma)`;
    rect.append(t);
    g.append(rect);
    if (x2 - x1 > 14) {
      const label = el('text', { x: (x1 + x2) / 2, y: 49, 'text-anchor': 'middle' });
      label.textContent = ABBR[p.id];
      g.append(label);
    }
    svg.append(g);
  }

  // Barres posées sur une même ligne de base (y = 30) : leur hauteur traduit l'abondance.
  for (const r of fossil.ranges) {
    svg.append(
      el('rect', {
        x: x(r.from),
        y: 8 + (1 - r.weight) * 18,
        width: Math.max(2, x(r.to) - x(r.from)),
        height: 4 + r.weight * 18,
        fill: fossil.color,
        opacity: 0.35 + 0.65 * r.weight,
        rx: 2,
      }),
    );
  }

  const axis = el('g', { class: 'axis' });
  for (const ma of [541, 400, 300, 200, 100, 0]) {
    const t = el('text', { x: x(ma), y: 72, 'text-anchor': ma === 541 ? 'start' : ma === 0 ? 'end' : 'middle' });
    t.textContent = `${ma} Ma`;
    axis.append(t);
  }
  svg.append(axis);
  return svg;
}
