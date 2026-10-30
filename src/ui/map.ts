import {
  AttributionControl,
  GeolocateControl,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type FilterSpecification,
  type GeoJSONSource,
  type MapGeoJSONFeature,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Le worker de MapLibre est autonome : Vite le copie tel quel et MapLibre le charge depuis le site.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { dataUrl } from '../data.ts';
import { drawSiteIcon } from './icons.ts';
import { PROTECTED_COLOR, SCORE_STOPS } from './colors.ts';
import { SITE_TYPES } from '../lib/sites.ts';
import type { Basemap, LayerId } from '../lib/hash.ts';

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Zoom à partir duquel les zones détaillées (par département) remplacent la vue d'ensemble. */
export const DETAIL_ZOOM = 8;

const ZONE_LAYERS = ['overview-fill', 'zones-fill', 'zones-line'];
const SITE_LAYERS = ['clusters', 'cluster-count', 'sites-icons'];
const PROTECTED_LAYERS = ['protected-fill', 'protected-line'];

function baseUrl(): string {
  return new URL('.', document.baseURI).href;
}

function style(basemap: Basemap): StyleSpecification {
  return {
    version: 8,
    glyphs: `${baseUrl()}glyphs/{fontstack}/{range}.pbf`,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">contributeurs OpenStreetMap</a>',
      },
      deps: { type: 'geojson', data: dataUrl('departements.json') },
      overview: { type: 'geojson', data: EMPTY },
      zones: { type: 'geojson', data: EMPTY },
      protected: { type: 'geojson', data: dataUrl('protected.json') },
      sites: { type: 'geojson', data: EMPTY, cluster: true, clusterMaxZoom: 11, clusterRadius: 42 },
      heat: { type: 'geojson', data: EMPTY },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#dfe7ea' } },
      // Fond choisi dès la création du style : avec le fond local, aucune tuile n'est demandée.
      { id: 'osm', type: 'raster', source: 'osm', layout: { visibility: basemap === 'osm' ? 'visible' : 'none' } },
      { id: 'deps-fill', type: 'fill', source: 'deps', layout: { visibility: basemap === 'local' ? 'visible' : 'none' }, paint: { 'fill-color': '#f2efe9' } },
      { id: 'deps-line', type: 'line', source: 'deps', paint: { 'line-color': '#8a8273', 'line-width': 0.6, 'line-opacity': 0.5 } },
      { id: 'overview-fill', type: 'fill', source: 'overview', maxzoom: DETAIL_ZOOM, paint: { 'fill-opacity': 0.6 } },
      { id: 'zones-fill', type: 'fill', source: 'zones', minzoom: DETAIL_ZOOM, paint: { 'fill-opacity': 0.5 } },
      { id: 'zones-line', type: 'line', source: 'zones', minzoom: 10, paint: { 'line-color': '#33415c', 'line-width': 0.4, 'line-opacity': 0.5 } },
      { id: 'protected-fill', type: 'fill', source: 'protected', paint: { 'fill-color': PROTECTED_COLOR, 'fill-opacity': 0.28 } },
      {
        id: 'protected-line',
        type: 'line',
        source: 'protected',
        paint: { 'line-color': PROTECTED_COLOR, 'line-width': ['case', ['==', ['get', 'geo'], 1], 2.5, 1.5], 'line-dasharray': [2, 1] },
      },
      {
        id: 'heat',
        type: 'heatmap',
        source: 'heat',
        maxzoom: 13,
        layout: { visibility: 'none' },
        paint: {
          'heatmap-weight': ['/', ['coalesce', ['get', 'score'], 0], 100],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 12, 2],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 8, 12, 30],
          'heatmap-opacity': 0.8,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.2,
            '#efedf5',
            0.45,
            '#bcbddc',
            0.7,
            '#756bb1',
            1,
            '#3f007d',
          ],
        },
      },
      {
        id: 'clusters',
        type: 'circle',
        source: 'sites',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#3d5a80',
          'circle-radius': ['step', ['get', 'point_count'], 13, 20, 17, 100, 22, 500, 28],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.9,
        },
      },
      {
        id: 'cluster-count',
        type: 'symbol',
        source: 'sites',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 },
        paint: { 'text-color': '#ffffff' },
      },
      {
        id: 'sites-icons',
        type: 'symbol',
        source: 'sites',
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['concat', 'site-', ['get', 'ty']],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'score'], 0]],
        },
      },
    ],
  };
}

export interface MapHandlers {
  onSite: (id: string) => void;
  onZone: (zone: Record<string, unknown> | null, prot: Record<string, unknown> | null) => void;
  onBackgroundClick: () => void;
}

export async function createMap(container: HTMLElement, basemap: Basemap, handlers: MapHandlers): Promise<MapLibreMap> {
  setWorkerUrl(workerUrl);
  const map = new MapLibreMap({
    container,
    style: style(basemap),
    center: [2.4, 46.6],
    zoom: 5,
    minZoom: 4,
    maxZoom: 18,
    hash: 'map',
    attributionControl: false,
    maxBounds: [
      [-12, 38],
      [16, 54],
    ],
    locale: {
      'NavigationControl.ZoomIn': 'Zoomer',
      'NavigationControl.ZoomOut': 'Dézoomer',
      'NavigationControl.ResetBearing': 'Réorienter vers le nord',
      'GeolocateControl.FindMyLocation': 'Me localiser (position calculée dans le navigateur, non transmise)',
      'GeolocateControl.LocationNotAvailable': 'Position indisponible',
      'AttributionControl.ToggleAttribution': 'Afficher les sources',
      'ScaleControl.Meters': 'm',
      'ScaleControl.Kilometers': 'km',
    },
  });
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(
    new GeolocateControl({ positionOptions: { enableHighAccuracy: false, maximumAge: 60000 }, trackUserLocation: false, showAccuracyCircle: true }),
    'top-right',
  );
  map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-right');
  map.addControl(
    new AttributionControl({
      compact: true,
      customAttribution: [
        'Géologie <a href="https://www.brgm.fr" target="_blank" rel="noopener noreferrer">BRGM</a> (Licence Ouverte)',
        'Occurrences <a href="https://paleobiodb.org" target="_blank" rel="noopener noreferrer">PBDB</a> (CC BY), <a href="https://www.gbif.org" target="_blank" rel="noopener noreferrer">GBIF</a>',
        'Espaces protégés PatriNat/INPN via IGN',
        'Limites Etalab',
      ],
    }),
    'bottom-right',
  );

  await new Promise<void>((resolve) => map.once('load', () => resolve()));
  // Sur mobile, l'attribution compacte reste repliée (bouton « i ») pour ne pas masquer la carte.
  if (window.innerWidth < 900) container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');

  for (const t of SITE_TYPES) {
    const canvas = drawSiteIcon(t, 2);
    const ctx = canvas.getContext('2d')!;
    map.addImage(`site-${t}`, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: 2 });
  }

  const interactive = ['sites-icons', 'clusters', 'zones-fill', 'overview-fill', 'protected-fill'];
  for (const id of interactive) {
    map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''));
  }

  map.on('click', async (e) => {
    const visible = interactive.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
    const features: MapGeoJSONFeature[] = map.queryRenderedFeatures(e.point, { layers: visible });
    const cluster = features.find((f) => f.layer.id === 'clusters');
    const site = features.find((f) => f.layer.id === 'sites-icons');
    if (site) return handlers.onSite(String(site.properties.id));
    if (cluster) {
      const src = map.getSource('sites') as GeoJSONSource;
      const zoom = await src.getClusterExpansionZoom(cluster.properties.cluster_id as number);
      map.easeTo({ center: (cluster.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      return;
    }
    const zone = features.find((f) => f.layer.id === 'zones-fill' || f.layer.id === 'overview-fill');
    const prot = features.find((f) => f.layer.id === 'protected-fill');
    if (zone || prot) handlers.onZone(zone?.properties ?? null, prot?.properties ?? null);
    else handlers.onBackgroundClick();
  });

  return map;
}

export function setFossilColors(map: MapLibreMap, fossilId: string): void {
  const color: ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['coalesce', ['get', `s_${fossilId}`], 0],
    ...SCORE_STOPS.flat(),
  ] as ExpressionSpecification;
  // Les scores faibles restent discrets pour laisser lire le fond de carte.
  const opacity: ExpressionSpecification = ['interpolate', ['linear'], ['coalesce', ['get', `s_${fossilId}`], 0], 1, 0.22, 50, 0.5, 100, 0.68];
  map.setPaintProperty('zones-fill', 'fill-color', color);
  map.setPaintProperty('overview-fill', 'fill-color', color);
  map.setPaintProperty('zones-fill', 'fill-opacity', opacity);
  map.setPaintProperty('overview-fill', 'fill-opacity', opacity);
}

export function setZoneFilter(map: MapLibreMap, filter: FilterSpecification): void {
  for (const id of ZONE_LAYERS) map.setFilter(id, filter);
}

export function setLayerVisibility(map: MapLibreMap, hidden: LayerId[], heatmap: boolean): void {
  const vis = (on: boolean) => (on ? 'visible' : 'none');
  for (const id of ZONE_LAYERS) map.setLayoutProperty(id, 'visibility', vis(!hidden.includes('zones')));
  for (const id of SITE_LAYERS) map.setLayoutProperty(id, 'visibility', vis(!hidden.includes('sites')));
  for (const id of PROTECTED_LAYERS) map.setLayoutProperty(id, 'visibility', vis(!hidden.includes('protected')));
  map.setLayoutProperty('heat', 'visibility', vis(heatmap));
}

export function setBasemap(map: MapLibreMap, basemap: Basemap): void {
  map.setLayoutProperty('osm', 'visibility', basemap === 'osm' ? 'visible' : 'none');
  map.setLayoutProperty('deps-fill', 'visibility', basemap === 'local' ? 'visible' : 'none');
}

export function setMapTheme(map: MapLibreMap, dark: boolean): void {
  // Inversion de la luminosité des tuiles raster puis rotation de teinte : fond sombre lisible.
  map.setPaintProperty('osm', 'raster-brightness-min', dark ? 0.92 : 0);
  map.setPaintProperty('osm', 'raster-brightness-max', dark ? 0.08 : 1);
  map.setPaintProperty('osm', 'raster-hue-rotate', dark ? 180 : 0);
  map.setPaintProperty('osm', 'raster-saturation', dark ? -0.35 : 0);
  map.setPaintProperty('background', 'background-color', dark ? '#1b2326' : '#dfe7ea');
  map.setPaintProperty('deps-fill', 'fill-color', dark ? '#262c29' : '#f2efe9');
  map.setPaintProperty('deps-line', 'line-color', dark ? '#7d8a84' : '#8a8273');
  map.setPaintProperty('zones-line', 'line-color', dark ? '#cfd8dc' : '#33415c');
}

export function setGeoJSON(map: MapLibreMap, source: string, data: GeoJSON.FeatureCollection): void {
  (map.getSource(source) as GeoJSONSource).setData(data);
}
