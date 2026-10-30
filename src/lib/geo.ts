export type Ring = number[][];
export type PolygonCoords = Ring[];

export type BBox = [number, number, number, number];

/** Point dans un anneau (lancer de rayon). */
export function pointInRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Point dans un polygone avec trous. */
export function pointInPolygon(x: number, y: number, polygon: PolygonCoords): boolean {
  if (polygon.length === 0 || !pointInRing(x, y, polygon[0])) return false;
  for (let i = 1; i < polygon.length; i++) if (pointInRing(x, y, polygon[i])) return false;
  return true;
}

export function polygonsOf(geometry: { type: string; coordinates: unknown }): PolygonCoords[] {
  if (geometry.type === 'Polygon') return [geometry.coordinates as PolygonCoords];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates as PolygonCoords[];
  return [];
}

export function bboxOfPolygon(polygon: PolygonCoords): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of polygon[0]) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

export function mergeBBox(a: BBox | null, b: BBox): BBox {
  if (!a) return b;
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

/** Distance approximative en mètres entre deux points (équirectangulaire, suffisant à petite échelle). */
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

/** Emprise de la France métropolitaine (Corse incluse). */
export const METRO_BBOX: BBox = [-5.6, 41.2, 9.8, 51.2];

export function inMetroBBox(lat: number, lon: number): boolean {
  return lon >= METRO_BBOX[0] && lon <= METRO_BBOX[2] && lat >= METRO_BBOX[1] && lat <= METRO_BBOX[3];
}

/** Centre approximatif d'une géométrie (moyenne des sommets de l'anneau extérieur le plus grand). */
export function roughCenter(geometry: { type: string; coordinates: unknown }): [number, number] | null {
  if (geometry.type === 'Point') return geometry.coordinates as [number, number];
  const polys = polygonsOf(geometry);
  if (polys.length === 0) return null;
  let best = polys[0][0];
  for (const p of polys) if (p[0].length > best.length) best = p[0];
  let sx = 0;
  let sy = 0;
  for (const [x, y] of best) {
    sx += x;
    sy += y;
  }
  return [sx / best.length, sy / best.length];
}
