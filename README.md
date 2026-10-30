# Fossiles de France

Carte web **gratuite** pour savoir où chercher des fossiles en France métropolitaine.
Vous choisissez un fossile (ammonites, trilobites, dents de requin…). La carte affiche alors :

- les **zones géologiquement favorables**, colorées selon un score de 0 à 100 ;
- les **sites connus** : occurrences publiées (Paleobiology Database, GBIF), carrières, falaises, sites paléontologiques et affleurements (OpenStreetMap), sites de l'Inventaire du patrimoine géologique ;
- les **zones protégées**, en rouge, où la collecte est interdite.

Un clic sur un site ou une zone affiche le nom, la commune, l'étage géologique, les fossiles déjà signalés, la source, la fiabilité, l'accessibilité et l'explication du score.

L'application est **statique** (Vite + TypeScript + MapLibre GL JS), sans backend ni compte, sans cookie ni mesure d'audience. Les données sont téléchargées et préparées **au moment du build** par les scripts du dossier `scripts/`, puis servies comme fichiers statiques.

> ⚠️ **Avant d'aller sur le terrain**
> - Collecte **interdite** dans les réserves naturelles (géologiques ou non), sous arrêté de protection de géotope et dans les cœurs de parcs nationaux.
> - **Propriété privée et carrières en activité** : autorisation du propriétaire ou de l'exploitant obligatoire.
> - **Falaises** : risque d'éboulement ; sur le littoral, attention à la marée montante.
> - **Données indicatives** : une découverte exceptionnelle doit être signalée à un muséum ou à une université.

---

## Sommaire

1. [Installation](#installation)
2. [Mettre à jour les données](#mettre-à-jour-les-données)
3. [Déploiement gratuit pas à pas](#déploiement-gratuit-pas-à-pas)
4. [Sources et licences](#sources-et-licences)
5. [Méthode du score](#méthode-du-score)
6. [Confidentialité](#confidentialité)
7. [Tests, lint et accessibilité](#tests-lint-et-accessibilité)
8. [Organisation du code](#organisation-du-code)
9. [Limites connues](#limites-connues)

---

## Installation

Prérequis : [Node.js](https://nodejs.org/) **22.18 ou plus récent**. Les scripts sont écrits en TypeScript et exécutés directement par Node, sans compilation.

```bash
npm install
npm run dev        # serveur de développement : http://localhost:5173
```

Les données préparées (`public/data/`) sont versionnées : l'application fonctionne dès l'installation. Pour les régénérer, voir la section suivante.

Autres commandes :

| Commande | Rôle |
|---|---|
| `npm run build` | vérification des types puis build de production dans `dist/` |
| `npm run preview` | sert `dist/` localement |
| `npm test` | tests unitaires et d'accessibilité (Vitest) |
| `npm run lint` | ESLint |
| `npm run data` | télécharge et prépare toutes les données |

## Mettre à jour les données

Toutes les données viennent de sources ouvertes et gratuites, **sans clé d'API**.

```bash
npm run data                         # 16 archives de démonstration (24 départements)
node scripts/all.ts --depts=14,50,61 # liste de départements choisie
node scripts/all.ts --depts=all      # toute la France (≈ 3 Go à télécharger, 30 à 60 min)
node scripts/all.ts --refresh        # ignore le cache des API (PBDB, GBIF, OSM, espaces protégés)
```

Les téléchargements bruts sont gardés dans `.cache/` (ignoré par git) ; une relance ne retélécharge que ce qui manque. Pour retraiter la géologie, supprimez `.cache/geology/`.

Étapes, lançables séparément :

| Script | Source | Produit |
|---|---|---|
| `npm run data:admin` | Etalab (communes, départements) | `public/data/departements.json`, `communes.json` (recherche de ville) |
| `npm run data:glyphs` | Noto Sans (Protomaps assets) | `public/glyphs/` |
| `npm run data:geology` | BRGM BD Charm-50 | `.cache/geology/*.json` (unités dissoutes et simplifiées) |
| `npm run data:protected` | PatriNat / INPN via Géoplateforme IGN | `public/data/protected.json`, sites INPG |
| `npm run data:pbdb` | Paleobiology Database | `.cache/occurrences-pbdb.json` |
| `npm run data:gbif` | GBIF | `.cache/occurrences-gbif.json`, `public/data/gbif-datasets.json` |
| `npm run data:osm` | OpenStreetMap (Overpass) | `.cache/osm.json` |
| `npm run data:build` | — | `public/data/sites.json`, `geology/<dép>.json`, `geology/index.json`, `geology/overview.json`, `meta.json` |

Les fossiles, leurs périodes de vie, milieux et roches préférées sont définis dans **`data/fossils.json`**. Après modification, relancez `npm run data:build`.

Le workflow GitHub `update-data.yml` relance cette préparation chaque mois (ou à la demande, avec le choix des départements) et commite les fichiers mis à jour sous l'identité anonyme du robot GitHub Actions.

## Déploiement gratuit pas à pas

L'application ne contient que des fichiers statiques : deux hébergeurs gratuits suffisent.

### Option A — GitHub Pages

1. Créez un dépôt **public** sur GitHub. Le nom d'utilisateur de votre compte apparaîtra dans l'URL : utilisez une organisation ou un compte dédié si vous voulez rester anonyme.
2. Configurez une identité git anonyme **dans ce dépôt** avant tout commit :
   ```bash
   git config user.name "anonymous"
   git config user.email "anonymous@invalid"
   ```
   Si GitHub refuse l'e-mail, utilisez l'adresse `ID+nom@users.noreply.github.com` fournie dans *Settings → Emails* (« Keep my email address private »).
3. Poussez le code :
   ```bash
   git add -A && git commit -m "Version initiale"
   git branch -M main
   git remote add origin https://github.com/<compte>/<depot>.git
   git push -u origin main
   ```
4. Sur GitHub : *Settings → Pages → Build and deployment → Source : **GitHub Actions***.
5. Le workflow `deploy.yml` lance le lint, les tests et le build, puis publie. L'adresse est `https://<compte>.github.io/<depot>/`. Le chemin relatif (`base: './'` dans `vite.config.ts`) fonctionne dans un sous-dossier.
6. Facultatif : *Actions → Mise à jour des données → Run workflow* pour régénérer les données (par exemple `all` pour toute la France).

### Option B — Cloudflare Pages

1. Poussez le dépôt sur GitHub ou GitLab (étapes 1 à 3 ci-dessus).
2. Tableau de bord Cloudflare : *Workers & Pages → Create → Pages → Connect to Git*, puis choisissez le dépôt.
3. Paramètres de build : **Framework preset** `None`, **Build command** `npm run build`, **Build output directory** `dist`, variable d'environnement `NODE_VERSION` = `24`.
4. *Save and Deploy*. Chaque push redéploie le site. Désactivez *Web Analytics* dans les réglages du projet pour respecter la politique sans mesure d'audience.

Limite à connaître : Cloudflare Pages refuse les fichiers de plus de 25 Mio. Les fichiers par département restent bien en dessous (≈ 1 Mo).

## Sources et licences

Chaque source a été vérifiée le 30/10/2026 : licence, accès réel et gratuité.

| Source | Accès | Licence | Format | Usage |
|---|---|---|---|---|
| **BRGM – BD Charm-50** (cartes géologiques harmonisées au 1/50 000, millésime 2019-2021) | [miroir data.cquest.org](http://data.cquest.org/brgm/bd_charm_50/2019/) (l'URL InfoTerre d'origine renvoie 404) ; [fiche data.gouv.fr](https://www.data.gouv.fr/datasets/cartes-geologiques-departementales-a-1-50-000-bd-charm-50/) | Licence Ouverte 2.0 | Shapefile Lambert-93 par département | âge, roches, milieu → zones favorables |
| BRGM – carte au 1/1 000 000 | WFS `geoservices.brgm.fr/geologie` (`LITHO_1M_SIMPLIFIEE`) | Licence Ouverte | WFS | **non utilisée** : pas d'attribut d'âge ; la page de téléchargement InfoTerre (formulaire) était hors service |
| **Paleobiology Database** | [API data1.2](https://paleobiodb.org/data1.2/) | CC BY 4.0 | JSON | occurrences fossiles publiées |
| **GBIF** | [API occurrence/search](https://techdocs.gbif.org/en/openapi/v1/occurrence), `basisOfRecord=FOSSIL_SPECIMEN` | CC0 1.0, CC BY 4.0 ou CC BY-NC 4.0 **selon le jeu de données** | JSON | spécimens de collections ; la licence de chaque jeu de données est affichée par site et listée dans le dialogue « Sources » |
| **OpenStreetMap** | [Overpass API](https://overpass-api.de/) (tuiles de 2°) | ODbL 1.0 | JSON | carrières, falaises, `geological=*` |
| Tuiles OpenStreetMap | `tile.openstreetmap.org` | © contributeurs OSM, [politique d'usage](https://operations.osmfoundation.org/policies/tiles/) | PNG | fond de carte (désactivable) |
| **PatriNat / INPN** (espaces protégés, INPG) | [WFS Géoplateforme IGN](https://data.geopf.fr/wfs/ows) (`patrinat_*`) ; le site inpn.mnhn.fr était inaccessible lors de la vérification | Licence Ouverte 2.0 | GeoJSON | réserves naturelles nationales, régionales et de Corse, arrêtés de géotope, cœurs et réserves intégrales de parcs nationaux ; sites de l'Inventaire du patrimoine géologique |
| **Etalab** | [contours administratifs](https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/), [API Découpage administratif](https://geo.api.gouv.fr/) | Licence Ouverte 2.0 | GeoJSON / JSON | communes, départements, recherche de ville |
| Noto Sans (glyphes) | [protomaps/basemaps-assets](https://github.com/protomaps/basemaps-assets) | SIL OFL 1.1 (`public/glyphs/OFL.txt`) | PBF | étiquettes des regroupements |
| MapLibre GL JS | npm | BSD-3-Clause | — | moteur de carte (embarqué, pas de CDN) |

Les attributions obligatoires sont affichées dans le contrôle d'attribution de la carte, dans chaque panneau de détail (source et licence par site) et dans le dialogue **Sources**, qui liste aussi chaque jeu de données GBIF avec son éditeur, sa licence et son DOI.

Le code est sous licence MIT (voir `LICENSE`). Les données conservent leurs licences d'origine.

## Méthode du score

Le score (0 à 100) est calculé **pour chaque unité de la carte géologique** et **pour chaque fossile**, à partir de `data/fossils.json` (fonction `scoreUnit` dans `src/lib/score.ts`, partagée par les scripts et l'application).

1. **Interprétation de la légende BRGM** (`src/lib/lithology.ts`, `src/lib/stratigraphy.ts`)
   - **Âge** : étages et périodes cités dans la légende (« Bathonien », « craie cénomanienne », « Jurassique supérieur »), sinon notation BRGM (`j4` = Callovien, `c1` = Cénomanien, `m3-4`…). En cas de contradiction, la notation l'emporte.
   - **Roches** : calcaire, marne, craie, argile, sable, falun, grès, schiste, conglomérat, houille/lignite, gypse, dolomie, travertin, silex.
   - **Milieu** : marin, continental, mixte ou inconnu (mots-clés : marin, récifal, lacustre, houiller…).
   - **Type** : sédimentaire, formation superficielle (alluvions, colluvions, altérites, lœss), magmatique, métamorphique.
2. **Calcul**

   ```
   score = 100 × âge × roche × milieu × facteur de type
   ```

   - **âge** (0–1) : part de l'intervalle d'âge de l'unité comprise dans les périodes de vie du fossile, pondérée par son abondance (ex. ammonites : 1 au Jurassique, 0,95 au Crétacé, 0,35 au Paléozoïque) ;
   - **roche** (0–1) : meilleure affinité parmi les roches de l'unité (ex. dents de requin : falun 1, sable 1, craie 0,7) ; 0,3 si aucune roche n'est reconnue ;
   - **milieu** (0–1) : affinité du fossile pour le milieu ; × 0,9 si mixte, × 0,7 si inconnu ;
   - **facteur de type** : 0 pour les roches magmatiques et métamorphiques, 0,3 pour les formations superficielles (fossiles seulement remaniés), 1 sinon.
3. **Bonus**
   - la légende **cite le fossile** (« marnes à ammonites », « calcaire à entroques ») : + 25, score minimum 55 ;
   - des **sites PBDB/GBIF signalant ce fossile** tombent dans l'unité : + 5 par site, au plus + 20, score minimum 50.
4. **Sites** : un site où le fossile est signalé vaut 100. Les autres (carrières, falaises…) prennent le score de l'unité géologique sur laquelle ils se trouvent. Les falaises ne sont conservées que si elles entaillent une unité de score ≥ 50 pour au moins un fossile, et une seule par maille d’environ 1 km (OSM découpe un escarpement en nombreux segments).

Chaque panneau affiche le détail du calcul (« Explication du score »).

**Fiabilité** d'un site : *haute* (affleurement, GPS, incertitude ≤ 1 km), *moyenne* (≤ 10 km, ou localisation rapportée à une commune), *faible* (au-delà). Les occurrences PBDB localisées seulement à l'échelle d'un bassin sédimentaire sont écartées.

## Confidentialité

- **Aucune donnée personnelle collectée ni publiée** : pas de compte, pas de cookie, pas de mesure d'audience, pas de formulaire.
- **Aucun CDN** : bibliothèques (MapLibre), glyphes et données sont servis par le site lui-même. Les polices de l'interface sont celles du système. Une politique de sécurité du contenu (CSP) est appliquée au build de production.
- **Géolocalisation facultative** : le bouton « me localiser » utilise l'API du navigateur ; la position sert uniquement à centrer la carte, elle n'est jamais envoyée ni stockée par l'application. Le navigateur ou le système peut toutefois recourir à son propre service de localisation.
- **Recherche de ville locale** : l'index des communes est téléchargé depuis le site, la saisie ne quitte pas le navigateur.
- **Stockage local** : seuls le thème choisi et le fait d'avoir lu l'avertissement sont mémorisés dans le `localStorage` du navigateur. L'état de la carte (fossile, filtres, position) est dans l'adresse (`#…`), jamais transmise au serveur.
- **Fond de carte, compromis documenté** : le fond OpenStreetMap charge ses tuiles depuis `tile.openstreetmap.org`, qui voit l'adresse IP du visiteur (ses règles de confidentialité s'appliquent). L'option **« Fond local minimal »** n'affiche que les limites départementales hébergées par le site : **aucune requête externe**.
  Alternative possible : héberger un extrait France au format [PMTiles](https://docs.protomaps.com/pmtiles/). Il est volumineux (plusieurs centaines de Mo à quelques Go selon les niveaux de zoom), ce qui dépasse les limites de GitHub Pages (fichiers de 100 Mo) et de Cloudflare Pages (25 Mio). Il faut alors un stockage objet, par exemple Cloudflare R2 dans sa tranche gratuite. Ce n'est pas mis en place ici.
- **Dépôt et commits** : aucun nom, e-mail ou pseudo dans le code, le README, `package.json` ou les métadonnées ; le `.gitignore` exclut `.env` et les fichiers locaux. Les commits utilisent l'auteur « anonymous » (voir le déploiement).

## Tests, lint et accessibilité

```bash
npm test     # Vitest
npm run lint # ESLint (typescript-eslint)
npm run typecheck
```

- `tests/stratigraphy.test.ts` : lecture des âges (étages, adjectifs, notations BRGM, qualificatifs), roches, milieux, types ;
- `tests/score.test.ts` : calcul du score, bornes, bonus, cas défavorables (granite, période hors vie, formations superficielles) ;
- `tests/sites.test.ts` : **fusion des données** (doublons, collections PBDB, fusion PBDB + GBIF à moins de 250 m, identifiants stables), fiabilité, typologie OSM, conseils d'accès ;
- `tests/filters.test.ts` : **filtres** des sites et des zones ; vérifie que l'expression MapLibre et la fonction JavaScript donnent le même résultat ; état dans l'URL ;
- `tests/a11y.test.ts` : audit **axe-core** de la page, de la barre latérale, des panneaux et des dialogues.

Accessibilité de base : navigation au clavier (liste déroulante conforme au motif ARIA « combobox », Échap ferme le panneau), lien d'évitement, contrôles étiquetés, icônes distinguées par la **forme** et pas seulement la couleur, palette de score sans rouge (réservé aux zones protégées), thème sombre, respect de `prefers-reduced-motion`.

## Organisation du code

```
data/fossils.json      définition des 13 fossiles (périodes, milieux, roches, fiches)
scripts/               préparation des données (Node + TypeScript, exécutées au build)
src/lib/               logique pure et testée : stratigraphie, lithologie, score, sites, filtres, état d'URL
src/ui/                interface : carte, barre latérale, panneaux, recherche, frise chronologique
public/data/           données préparées, servies telles quelles
tests/                 tests Vitest
```

## Limites connues

- **Couverture géologique** : par défaut, 16 archives de démonstration sont préparées (24 départements, dont l'Île-de-France et le Nord–Pas-de-Calais livrés groupés). Ailleurs, la carte n'affiche que les sites connus. `--depts=all` couvre toute la métropole.
- **Interprétation automatique des légendes** : les âges et roches sont déduits par mots-clés. Certaines légendes rares sont mal lues ou restent sans âge (score 0). La notation BRGM varie un peu d'une carte à l'autre.
- **Échelle** : la BD Charm-50 est au 1/50 000 et simplifiée à environ 120 m. Une zone colorée indique la roche affleurante, pas un gisement avéré, et les dépôts superficiels peuvent la masquer.
- **Occurrences** : leur précision de localisation est très variable (d'où l'indice de fiabilité). Par politesse envers l'API publique de GBIF, qui réduit fortement son débit après quelques centaines de Mo, le script garde au plus 9 000 enregistrements par fossile : les bivalves, gastéropodes et plantes sont donc **échantillonnés**. Pour tout télécharger (plafond technique de l'API : 100 000), utilisez `node scripts/fetch-gbif.ts --gbif-max=100000`, de préférence en plusieurs fois.
- **Zones protégées** : seuls les statuts où la collecte est en principe interdite sont représentés (réserves naturelles, géotopes, cœurs et réserves intégrales de parcs nationaux). Des règlements locaux (arrêtés municipaux, sites classés, terrains du Conservatoire du littoral) peuvent aussi l'interdire.
- **Sources** : le miroir de la BD Charm-50 (data.cquest.org) est communautaire. Si l'INPN rétablit ses téléchargements ou si le BRGM republie un lien direct, il suffit de changer l'URL dans le script concerné.
