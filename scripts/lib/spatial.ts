import Flatbush from 'flatbush';
import { bboxOfPolygon, pointInPolygon, polygonsOf, type PolygonCoords } from '../../src/lib/geo.ts';
import type { Feature } from './util.ts';

/** Index spatial de polygones pour répondre vite à « dans quel polygone tombe ce point ? ». */
export class PolygonIndex<P> {
  private index: Flatbush | null = null;
  private parts: Array<{ polygon: PolygonCoords; feature: Feature<P> }> = [];

  constructor(features: Array<Feature<P>>) {
    for (const f of features) {
      if (!f.geometry) continue;
      for (const polygon of polygonsOf(f.geometry)) if (polygon.length) this.parts.push({ polygon, feature: f });
    }
    if (this.parts.length === 0) return;
    this.index = new Flatbush(this.parts.length);
    for (const p of this.parts) {
      const [a, b, c, d] = bboxOfPolygon(p.polygon);
      this.index.add(a, b, c, d);
    }
    this.index.finish();
  }

  /** Premier polygone contenant le point (lon, lat), ou null. */
  find(lon: number, lat: number): Feature<P> | null {
    if (!this.index) return null;
    for (const i of this.index.search(lon, lat, lon, lat)) {
      const p = this.parts[i];
      if (pointInPolygon(lon, lat, p.polygon)) return p.feature;
    }
    return null;
  }
}
