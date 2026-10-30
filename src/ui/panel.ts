import { extLink, h } from './dom.ts';
import { timeline } from './timeline.ts';
import { scoreColor, scoreTextColor } from './colors.ts';
import { siteIconUrl } from './icons.ts';
import type { SiteProps, ZoneProps } from '../data.ts';
import { FOSSILS, FOSSIL_BY_ID } from '../lib/fossils.ts';
import { ENV_LABELS, KIND_LABELS, LITH_LABELS, interpretUnit } from '../lib/lithology.ts';
import { scoreLabel, scoreUnit } from '../lib/score.ts';
import { SITE_TYPE_LABELS, SOURCE_LABELS } from '../lib/sites.ts';
import { formatAge } from '../lib/stratigraphy.ts';
import type { Env, Fossil, LithClass, SourceId, UnitKind } from '../lib/types.ts';

const RELIABILITY_TEXT = {
  haute: 'Haute : localisation précise (affleurement ou point GPS).',
  moyenne: 'Moyenne : localisation à quelques kilomètres près.',
  faible: 'Faible : localisation approximative (commune ou région).',
};

function scoreBlock(score: number, fossil: Fossil, lines: string[]): HTMLElement {
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'score' },
      h('span', { class: 'score-badge', style: `background:${scoreColor(score || 1)};color:${scoreTextColor(score)}` }, String(score)),
      h('span', {}, h('strong', {}, `${scoreLabel(score)}`), ` pour les ${fossil.name.toLowerCase()} (sur 100)`),
    ),
    lines.length ? h('details', {}, h('summary', {}, 'Explication du score'), h('ul', { class: 'plain' }, ...lines.map((l) => h('li', {}, l)))) : null,
  );
}

function fossilChips(ids: string[]): HTMLElement {
  return h(
    'ul',
    { class: 'chips' },
    ...ids.map((id) => {
      const f = FOSSIL_BY_ID[id];
      return h('li', {}, h('span', { class: 'swatch', style: `background:${f?.color ?? '#888'}`, 'aria-hidden': 'true' }), f?.name ?? id);
    }),
  );
}

function protectedAlert(text: string, url?: string): HTMLElement {
  return h(
    'div',
    { class: 'alert danger', role: 'alert' },
    h('strong', {}, 'Collecte interdite. '),
    text,
    url ? h('span', {}, ' ', extLink(url, 'Fiche INPN')) : null,
  );
}

/** Détails d'un site connu. */
export function siteDetails(p: SiteProps, fossilId: string): Node[] {
  const fossil = FOSSIL_BY_ID[fossilId];
  const score = p.sc[fossilId] ?? 0;
  const lines: string[] = [];
  if (p.fo.includes(fossilId)) {
    lines.push(`Des ${fossil.name.toLowerCase()} ont déjà été signalés sur ce site (score maximal).`);
  } else if (p.d) {
    const r = scoreUnit(fossil, interpretUnit(p.n ?? '', p.d));
    lines.push(...r.lines);
    if (score > r.score) lines.push('Bonus : ce fossile est signalé ailleurs dans la même formation géologique.');
  } else {
    lines.push("Aucune unité géologique cartographiée sous ce point (département non préparé, ou point sur le littoral) : score non calculé.");
  }
  // Âge de l'unité cartographiée sous le point, distinct de l'âge déclaré par la source.
  const unitAge = p.d ? formatAge(interpretUnit(p.n ?? '', p.d).age) : null;
  const declared = p.iv
    ? `${p.iv}${p.b !== undefined && p.t !== undefined ? ` (${formatAge({ base: p.b, top: p.t })})` : ''}`
    : null;

  return [
    h('p', { class: 'kicker' }, h('img', { src: siteIconUrl(p.ty), alt: '', width: 16, height: 16 }), ' ', SITE_TYPE_LABELS[p.ty]),
    h('h2', { id: 'panel-title' }, p.nm || (p.cm ? `Site fossilifère de ${p.cm}` : SITE_TYPE_LABELS[p.ty])),
    p.prot ? protectedAlert(`Ce point est situé dans : ${p.prot}.`) : null,
    h(
      'dl',
      { class: 'facts' },
      h('dt', {}, 'Commune'),
      h('dd', {}, p.cm ? `${p.cm} (${p.dep})` : 'inconnue'),
      h('dt', {}, 'Étage géologique'),
      h('dd', {}, p.d ? `${p.d}${p.n ? ` [${p.n}]` : ''}` : 'non disponible', unitAge ? h('div', { class: 'muted' }, unitAge) : null),
      declared ? h('dt', {}, 'Âge des fossiles') : null,
      declared ? h('dd', {}, declared) : null,
      h('dt', {}, 'Fiabilité'),
      h('dd', {}, RELIABILITY_TEXT[p.rel]),
      h('dt', {}, 'Accessibilité'),
      h('dd', {}, p.acc),
    ),
    h('h3', {}, 'Fossiles déjà signalés'),
    p.fo.length
      ? h(
          'div',
          {},
          fossilChips(p.fo),
          h('p', { class: 'muted' }, `${p.oc} occurrence${p.oc > 1 ? 's' : ''}. Taxons : ${p.tx.join(', ')}.`),
        )
      : h('p', { class: 'muted' }, 'Aucun fossile signalé dans les bases ouvertes consultées.'),
    h('h3', {}, 'Score'),
    scoreBlock(score, fossil, lines),
    h('h3', {}, 'Sources'),
    h(
      'ul',
      { class: 'plain' },
      ...p.refs.map((r) =>
        h('li', {}, r.u ? extLink(r.u, r.l || SOURCE_LABELS[r.s as SourceId]) : r.l, h('span', { class: 'muted' }, ` — ${SOURCE_LABELS[r.s as SourceId] ?? r.s}, ${r.li}`)),
      ),
    ),
  ].filter((x): x is HTMLElement => !!x);
}

/** Détails d'une zone géologique cliquée (et de la protection éventuelle au même endroit). */
export function zoneDetails(
  z: ZoneProps | null,
  prot: { nm: string; ty: string; url?: string; geo?: number } | null,
  fossilId: string,
  depName: string,
): Node[] {
  const fossil = FOSSIL_BY_ID[fossilId];
  const out: Array<Node | null> = [];
  if (prot) {
    out.push(
      h('p', { class: 'kicker' }, prot.ty),
      h('h2', { id: 'panel-title' }, prot.nm),
      protectedAlert(
        prot.geo ? 'Espace protégé reconnu pour son intérêt géologique.' : 'Espace protégé : le prélèvement de roches et de fossiles y est interdit ou strictement réglementé.',
        prot.url || undefined,
      ),
    );
  }
  if (z) {
    const unit = interpretUnit(z.n, z.d);
    const evidence = Number(z[`ev_${fossilId}`] ?? 0);
    const r = scoreUnit(fossil, unit, evidence);
    const others = FOSSILS.map((f) => ({ f, s: Number(z[`s_${f.id}`] ?? 0) }))
      .filter((x) => x.s > 0 && x.f.id !== fossilId)
      .sort((a, b) => b.s - a.s)
      .slice(0, 4);
    out.push(
      h('p', { class: 'kicker' }, `Zone géologique · ${depName}`),
      prot ? h('h3', {}, z.d) : h('h2', { id: 'panel-title' }, z.d),
      h(
        'dl',
        { class: 'facts' },
        h('dt', {}, 'Notation'),
        h('dd', {}, z.n || '—'),
        h('dt', {}, 'Âge'),
        h('dd', {}, formatAge(unit.age)),
        h('dt', {}, 'Roches'),
        h('dd', {}, unit.liths.length ? unit.liths.map((l: LithClass) => LITH_LABELS[l]).join(', ') : 'non précisées'),
        h('dt', {}, 'Type'),
        h('dd', {}, KIND_LABELS[unit.kind as UnitKind]),
        h('dt', {}, 'Milieu'),
        h('dd', {}, ENV_LABELS[unit.env as Env]),
      ),
      h('h3', {}, 'Score'),
      scoreBlock(r.score, fossil, r.lines),
      others.length
        ? h(
            'p',
            { class: 'muted' },
            'Aussi favorable pour : ',
            others.map((o) => `${o.f.name.toLowerCase()} (${o.s})`).join(', '),
            '.',
          )
        : null,
      h(
        'p',
        { class: 'muted' },
        'Source : cartes géologiques harmonisées BD Charm-50 © BRGM, Licence Ouverte 2.0. Les zones indiquent la roche affleurante, pas un gisement avéré.',
      ),
    );
  }
  return out.filter((x): x is Node => !!x);
}

/** Fiche descriptive d'un fossile. */
export function fossilSheet(fossil: Fossil, stats: { sites: number; zones: number }): Node[] {
  return [
    h('p', { class: 'kicker' }, 'Fiche fossile'),
    h('h2', { id: 'panel-title' }, fossil.name),
    h('p', {}, h('strong', {}, fossil.summary)),
    h('p', {}, fossil.description),
    h('h3', {}, 'Période géologique'),
    h('p', { class: 'muted' }, fossil.periodText),
    h('div', { class: 'timeline' }, timeline(fossil)),
    h('h3', {}, 'Roches typiques'),
    h('p', {}, fossil.rocks),
    h('h3', {}, "Conseils d'identification"),
    h('ul', { class: 'plain' }, ...fossil.identification.map((t) => h('li', {}, t))),
    h('h3', {}, 'Outils conseillés'),
    h('ul', { class: 'plain' }, ...fossil.tools.map((t) => h('li', {}, t))),
    h('h3', {}, 'Dans les données'),
    h(
      'p',
      { class: 'muted' },
      `${stats.sites} sites connus signalent ce fossile ; ${stats.zones} unités géologiques des départements préparés ont un score d'au moins 50.`,
    ),
    h(
      'div',
      { class: 'alert info' },
      'Ramassez seulement ce qui est déjà détaché, sur un terrain autorisé. Une pièce exceptionnelle (squelette, empreinte rare) doit rester en place et être signalée à un muséum ou à une université.',
    ),
  ];
}
