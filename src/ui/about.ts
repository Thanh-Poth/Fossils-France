import { extLink, h } from './dom.ts';
import type { GbifDataset, Meta } from '../data.ts';

const SOURCES: Array<{ name: string; url: string; license: string; use: string }> = [
  {
    name: 'BRGM – BD Charm-50 (cartes géologiques harmonisées au 1/50 000)',
    url: 'https://www.data.gouv.fr/datasets/cartes-geologiques-departementales-a-1-50-000-bd-charm-50/',
    license: 'Licence Ouverte 2.0',
    use: 'âge et nature des terrains (zones favorables)',
  },
  {
    name: 'Paleobiology Database',
    url: 'https://paleobiodb.org/',
    license: 'CC BY 4.0',
    use: 'occurrences de fossiles publiées dans la littérature',
  },
  {
    name: 'GBIF – Global Biodiversity Information Facility',
    url: 'https://www.gbif.org/',
    license: 'CC0, CC BY 4.0 ou CC BY-NC 4.0 selon le jeu de données (liste ci-dessous)',
    use: 'spécimens fossiles de collections',
  },
  {
    name: 'OpenStreetMap',
    url: 'https://www.openstreetmap.org/copyright',
    license: 'ODbL 1.0 (données) ; tuiles © contributeurs OpenStreetMap',
    use: 'carrières, falaises, sites paléontologiques, fond de carte',
  },
  {
    name: 'PatriNat (OFB, MNHN, CNRS, IRD) – INPN, via la Géoplateforme IGN',
    url: 'https://inpn.mnhn.fr/',
    license: 'Licence Ouverte 2.0',
    use: 'espaces protégés et Inventaire du patrimoine géologique',
  },
  {
    name: 'Etalab – contours administratifs et API Découpage administratif',
    url: 'https://geo.api.gouv.fr/',
    license: 'Licence Ouverte 2.0',
    use: 'communes, départements, recherche de ville',
  },
  {
    name: 'Police Noto Sans (glyphes de la carte)',
    url: 'https://github.com/protomaps/basemaps-assets',
    license: 'SIL Open Font License 1.1',
    use: 'étiquettes des regroupements de sites',
  },
];

export function aboutContent(meta: Meta | null, datasets: GbifDataset[]): Node[] {
  const nodes: Array<Node | null> = [
    h('h2', { id: 'dlg-about-title' }, 'Sources, méthode et confidentialité'),
    meta
      ? h(
          'p',
          { class: 'muted' },
          `Données préparées le ${meta.generated} : ${meta.counts.pbdb} occurrences PBDB, ${meta.counts.gbif} occurrences GBIF, ` +
            `${meta.counts.sites} sites, ${meta.counts.zones} unités géologiques (${meta.departements.length} départements), ${meta.counts.protected} espaces protégés.`,
        )
      : null,
    h('h3', {}, 'Sources et licences'),
    h(
      'ul',
      { class: 'plain' },
      ...SOURCES.map((s) => h('li', {}, extLink(s.url, s.name), ` — ${s.license}. Utilisé pour : ${s.use}.`)),
    ),
    h('h3', {}, 'Calcul du score (0 à 100)'),
    h(
      'p',
      {},
      'Pour chaque unité de la carte géologique : score = 100 × compatibilité d’âge × affinité de la roche × compatibilité du milieu de dépôt. ' +
        'Les roches magmatiques et métamorphiques valent 0 ; les formations superficielles (alluvions, colluvions, altérites) sont multipliées par 0,3. ' +
        'Bonus : +25 (minimum 55) si la légende de la carte cite le fossile ; +5 par site où le fossile est déjà signalé dans la formation (maximum +20, minimum 50). ' +
        'Chaque panneau détaille le calcul.',
    ),
    h('h3', {}, 'Confidentialité'),
    h(
      'ul',
      { class: 'plain' },
      h('li', {}, 'Aucun compte, aucun cookie, aucune mesure d’audience, aucune donnée collectée.'),
      h('li', {}, 'Le bouton « me localiser » calcule votre position dans le navigateur ; elle n’est ni envoyée ni enregistrée.'),
      h('li', {}, 'Toutes les données, bibliothèques et polices sont servies par ce site. Seul le fond OpenStreetMap charge des tuiles depuis tile.openstreetmap.org, qui voit donc votre adresse IP : choisissez le « fond local minimal » pour l’éviter.'),
      h('li', {}, 'Vos préférences (thème, avertissement lu) restent dans le stockage local de votre navigateur.'),
    ),
    h('h3', {}, `Jeux de données GBIF utilisés (${datasets.length})`),
    datasets.length
      ? h(
          'table',
          { class: 'datasets' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Jeu de données'), h('th', { scope: 'col' }, 'Éditeur'), h('th', { scope: 'col' }, 'Licence'), h('th', { scope: 'col' }, 'Occ.'))),
          h(
            'tbody',
            {},
            ...datasets.map((d) =>
              h(
                'tr',
                {},
                h('td', {}, extLink(d.doi ? `https://doi.org/${d.doi}` : `https://www.gbif.org/dataset/${d.key}`, d.title)),
                h('td', {}, d.publisher),
                h('td', {}, d.license),
                h('td', {}, String(d.count)),
              ),
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'Aucun.'),
    h('h3', {}, 'Avertissement'),
    h(
      'p',
      {},
      'Données indicatives, issues de cartes au 1/50 000 et de bases collaboratives. Elles ne garantissent ni la présence de fossiles ni le droit d’accès. Vérifiez toujours la réglementation locale.',
    ),
  ];
  return nodes.filter((x): x is Node => x !== null);
}
