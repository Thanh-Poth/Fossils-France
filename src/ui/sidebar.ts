import { h } from './dom.ts';
import { combobox } from './combobox.ts';
import { siteIconUrl } from './icons.ts';
import { FOSSILS, FOSSIL_BY_ID } from '../lib/fossils.ts';
import { PERIODS } from '../lib/stratigraphy.ts';
import { SITE_TYPES, SITE_TYPE_LABELS } from '../lib/sites.ts';
import { normalize } from '../lib/text.ts';
import type { AppState, LayerId } from '../lib/hash.ts';
import type { SiteType } from '../lib/types.ts';

export interface SidebarDeps {
  getState: () => AppState;
  update: (patch: Partial<AppState>) => void;
  departements: Array<{ code: string; nom: string }>;
  withZones: Set<string>;
  openSheet: () => void;
}

const LAYER_LABELS: Record<LayerId, string> = {
  zones: 'Zones favorables',
  sites: 'Sites connus',
  protected: 'Zones protégées (collecte interdite)',
};

export function buildSidebar(root: HTMLElement, deps: SidebarDeps) {
  const s = deps.getState();

  // --- Fossile recherché
  const picker = combobox({
    id: 'fossil-input',
    label: 'Fossile recherché',
    placeholder: 'Ammonites, trilobites…',
    openOnFocus: true,
    search: (q) => {
      const current = FOSSIL_BY_ID[deps.getState().fossil];
      const nq = normalize(q);
      const all = !nq || (current && normalize(current.name) === nq);
      return FOSSILS.filter((f) => all || normalize(f.name).includes(nq)).map((f) => ({ id: f.id, label: f.name, color: f.color }));
    },
    onSelect: (o) => deps.update({ fossil: o.id }),
  });
  picker.setValue(FOSSIL_BY_ID[s.fossil].name);
  const summary = h('p', { class: 'picker-current' });
  const renderSummary = () => {
    const f = FOSSIL_BY_ID[deps.getState().fossil];
    summary.replaceChildren(
      h('span', { class: 'swatch', style: `background:${f.color}`, 'aria-hidden': 'true' }),
      h('span', {}, f.summary, ' ', h('button', { type: 'button', class: 'link-btn', onclick: deps.openSheet }, 'Voir la fiche')),
    );
  };
  renderSummary();

  // --- Filtres
  const period = h(
    'select',
    { id: 'f-period', onchange: () => deps.update({ filters: { ...deps.getState().filters, period: period.value as AppState['filters']['period'] } }) },
    h('option', { value: '' }, 'Toutes les périodes'),
    ...PERIODS.map((p) => h('option', { value: p.id }, p.name)),
  );
  period.value = s.filters.period;

  const dep = h(
    'select',
    { id: 'f-dep', onchange: () => deps.update({ filters: { ...deps.getState().filters, dep: dep.value } }) },
    h('option', { value: '' }, 'Tous les départements'),
    ...deps.departements.map((d) =>
      h('option', { value: d.code }, `${d.code} – ${d.nom}${deps.withZones.has(d.code) ? '' : ' (sites seulement)'}`),
    ),
  );
  dep.value = s.filters.dep;

  const minOut = h('output', { for: 'f-min', id: 'f-min-out' }, String(s.filters.minScore));
  const min = h('input', {
    id: 'f-min',
    type: 'range',
    min: 0,
    max: 100,
    step: 5,
    value: s.filters.minScore,
    'aria-describedby': 'f-min-out',
    oninput: () => {
      minOut.textContent = min.value;
    },
    onchange: () => deps.update({ filters: { ...deps.getState().filters, minScore: Number(min.value) } }),
  });

  const typeBoxes = SITE_TYPES.map((t) => {
    const box = h('input', {
      type: 'checkbox',
      id: `ty-${t}`,
      value: t,
      checked: s.filters.types.length === 0 || s.filters.types.includes(t),
      onchange: () => {
        const checked = typeBoxes.filter((b) => b.checked).map((b) => b.value as SiteType);
        // Tous cochés = aucun filtre (forme la plus courte dans l'URL).
        deps.update({ filters: { ...deps.getState().filters, types: checked.length === SITE_TYPES.length ? [] : checked } });
      },
    });
    return box;
  });

  // --- Couches
  const layerBoxes = (Object.keys(LAYER_LABELS) as LayerId[]).map((id) =>
    h('input', {
      type: 'checkbox',
      id: `layer-${id}`,
      checked: !s.hidden.includes(id),
      onchange: (e: Event) => {
        const on = (e.target as HTMLInputElement).checked;
        const hidden = deps.getState().hidden.filter((x) => x !== id);
        deps.update({ hidden: on ? hidden : [...hidden, id] });
      },
    }),
  );
  const heat = h('input', {
    type: 'checkbox',
    id: 'layer-heat',
    checked: s.heatmap,
    onchange: () => deps.update({ heatmap: heat.checked }),
  });
  const baseOsm = h('input', { type: 'radio', name: 'basemap', id: 'base-osm', value: 'osm', checked: s.basemap === 'osm', onchange: () => deps.update({ basemap: 'osm' }) });
  const baseLocal = h('input', {
    type: 'radio',
    name: 'basemap',
    id: 'base-local',
    value: 'local',
    checked: s.basemap === 'local',
    onchange: () => deps.update({ basemap: 'local' }),
  });

  const resetBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: () => deps.update({ filters: { period: '', dep: '', types: [], minScore: 0 } }),
    },
    'Réinitialiser les filtres',
  );

  root.replaceChildren(
    h('section', { class: 'section', 'aria-labelledby': 'h-fossil' }, h('h2', { id: 'h-fossil' }, 'Fossile'), picker.root, summary),
    h(
      'section',
      { class: 'section', 'aria-labelledby': 'h-filters' },
      h('h2', { id: 'h-filters' }, 'Filtres'),
      h('div', { class: 'field' }, h('label', { for: 'f-period' }, 'Période géologique'), period),
      h('div', { class: 'field' }, h('label', { for: 'f-dep' }, 'Département'), dep),
      h('div', { class: 'field' }, h('label', { for: 'f-min' }, 'Score minimum : ', minOut), min),
      h(
        'fieldset',
        {},
        h('legend', {}, 'Types de sites'),
        ...SITE_TYPES.map((t, i) =>
          h('label', { class: 'check', for: `ty-${t}` }, typeBoxes[i], h('img', { src: siteIconUrl(t), alt: '' }), SITE_TYPE_LABELS[t]),
        ),
      ),
      resetBtn,
    ),
    h(
      'section',
      { class: 'section', 'aria-labelledby': 'h-layers' },
      h('h2', { id: 'h-layers' }, 'Couches'),
      ...(Object.keys(LAYER_LABELS) as LayerId[]).map((id, i) => h('label', { class: 'check', for: `layer-${id}` }, layerBoxes[i], LAYER_LABELS[id])),
      h('label', { class: 'check', for: 'layer-heat' }, heat, 'Carte de chaleur des sites'),
      h(
        'fieldset',
        {},
        h('legend', {}, 'Fond de carte'),
        h('label', { class: 'check', for: 'base-osm' }, baseOsm, 'OpenStreetMap (tuiles chargées depuis openstreetmap.org)'),
        h('label', { class: 'check', for: 'base-local' }, baseLocal, 'Fond local minimal (aucune requête externe)'),
      ),
    ),
    h(
      'section',
      { class: 'section', 'aria-labelledby': 'h-legend' },
      h('h2', { id: 'h-legend' }, 'Légende'),
      h('p', { class: 'muted' }, 'Score de la zone pour le fossile choisi'),
      h('div', { class: 'legend-ramp', role: 'img', 'aria-label': 'Dégradé du jaune pâle (score faible) au bleu foncé (score élevé)' }),
      h('div', { class: 'legend-scale', 'aria-hidden': 'true' }, h('span', {}, '1'), h('span', {}, '50'), h('span', {}, '100')),
      h('div', { class: 'legend-row' }, h('span', { class: 'legend-protected', 'aria-hidden': 'true' }), 'Zone protégée : collecte interdite'),
      h(
        'p',
        { class: 'muted' },
        `Zones détaillées disponibles pour ${deps.withZones.size} départements ; ailleurs, seuls les sites connus sont affichés.`,
      ),
    ),
  );

  return {
    sync() {
      const st = deps.getState();
      picker.setValue(FOSSIL_BY_ID[st.fossil].name);
      renderSummary();
      period.value = st.filters.period;
      dep.value = st.filters.dep;
      min.value = String(st.filters.minScore);
      minOut.textContent = String(st.filters.minScore);
      typeBoxes.forEach((b) => (b.checked = st.filters.types.length === 0 || st.filters.types.includes(b.value as SiteType)));
      (Object.keys(LAYER_LABELS) as LayerId[]).forEach((id, i) => (layerBoxes[i].checked = !st.hidden.includes(id)));
      heat.checked = st.heatmap;
      baseOsm.checked = st.basemap === 'osm';
      baseLocal.checked = st.basemap === 'local';
    },
  };
}
