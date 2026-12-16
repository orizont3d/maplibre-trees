// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Planting trees inside a polygon (a park), as data: a seeded Poisson disk (Bridson's algorithm) that keeps every two
// trees at least `minDistance` apart and every tree inside the polygon (outside its holes, `margin` meters in from its
// edges), thinned evenly to a density. Pure and independent of MapLibre and Three.js: the same polygon and the same seed
// give the same trees. The trees are a planting drawn by rule, not a survey: label them as such.
import { hash01, seededRandom } from './hash.js';

/** A coordinate pair: [longitude, latitude] in degrees, or [x, y] in meters in a frame of `localMeters`. */
export type Position = [number, number];
type Ring = Position[];
type PolygonRings = Ring[];

/** A GeoJSON Polygon or MultiPolygon geometry, a Feature with one, or the rings of one polygon. */
export type PolygonInput =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }
  | { type: 'Feature'; geometry: { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] }; properties?: unknown }
  | number[][][];

/** Options of `poissonDisk`. */
export interface PoissonOptions {
  /** The least distance between two trees, meters. */
  minDistance: number;
  /** Trees per hectare (10,000 m2); absent: as many as the distance allows. */
  density?: number;
  /** At most this many trees. */
  max?: number;
  /** Meters to keep from the polygon's edges (and its holes' edges). Default 0. */
  margin?: number;
  /** The seed of the draw: the same seed gives the same points. Default 0. */
  seed?: number;
  /** Candidates tried around each point before it is retired (Bridson's k). Default 30. */
  tries?: number;
}

const RAD = Math.PI / 180;
const EARTH = 6371008.8;

/** The polygons (each its rings) of an input; throws when there is none. */
export function polygonsOf(input: PolygonInput): PolygonRings[] {
  const g = Array.isArray(input) ? { type: 'Polygon' as const, coordinates: input } : input.type === 'Feature' ? input.geometry : input;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : null;
  if (!polys) throw new TypeError('maplibre-trees: placement: expected a Polygon or MultiPolygon');
  const out = polys.map((rings) => rings.map((r) => r.map((p) => {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new TypeError('maplibre-trees: placement: a polygon coordinate is not a number');
    return [p[0], p[1]] as Position;
  }))).filter((rings) => rings[0] && rings[0].length >= 3);
  if (!out.length) throw new RangeError('maplibre-trees: placement: the polygon has no ring of 3 or more points');
  return out;
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point is inside a polygon's outer ring and outside its holes (in any units, as long as they match). */
export const inPolygon = (p: Position, rings: PolygonRings): boolean => rings.length > 0 && inRing(p[0], p[1], rings[0]) && !rings.slice(1).some((h) => inRing(p[0], p[1], h));

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** The distance from a point to the nearest edge of any ring. */
const edgeDistance = (p: Position, rings: PolygonRings) => {
  let d = Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, segDist(p[0], p[1], r[j][0], r[j][1], r[i][0], r[i][1]));
  return d;
};

/** A local frame in meters around `o` (equirectangular: right to centimeters within a few kilometers). */
export function localMeters(o: Position) {
  const kx = RAD * Math.cos(o[1] * RAD) * EARTH, ky = RAD * EARTH;
  return {
    to: (p: Position): Position => [(p[0] - o[0]) * kx, (p[1] - o[1]) * ky],
    from: (x: number, y: number): Position => [o[0] + x / kx, o[1] + y / ky],
  };
}

const ringArea = (r: Ring) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a) / 2; };

/** A polygon's area in square meters (holes subtracted). */
export function areaM2(input: PolygonInput): number {
  const polys = polygonsOf(input);
  const L = localMeters(centerOf(polys));
  return polys.reduce((s, rings) => s + ringArea(rings[0].map(L.to)) - rings.slice(1).reduce((h, r) => h + ringArea(r.map(L.to)), 0), 0);
}

function centerOf(polys: PolygonRings[]): Position {
  let x = 0, y = 0, n = 0;
  for (const rings of polys) for (const p of rings[0]) { x += p[0]; y += p[1]; n++; }
  return [x / n, y / n];
}

/**
 * Points inside a polygon at least `minDistance` meters apart (a Poisson disk, Bridson 2007), thinned evenly to
 * `density` per hectare and to `max`. Each part of a MultiPolygon, and each pocket of a concave one, is filled: new
 * seeds are drawn inside the polygon until none lands clear of the others. Pure: the same input and seed give the same
 * points, in the same order.
 */
export function poissonDisk(input: PolygonInput, o: PoissonOptions): Position[] {
  const r = o.minDistance;
  if (!(r > 0) || !Number.isFinite(r)) throw new RangeError('maplibre-trees: poissonDisk: minDistance must be a number above 0');
  if (o.density !== undefined && !(o.density >= 0)) throw new RangeError('maplibre-trees: poissonDisk: density must be 0 or more');
  const margin = Math.max(0, o.margin ?? 0), k = Math.max(1, Math.round(o.tries ?? 30));
  const polys = polygonsOf(input);
  const L = localMeters(centerOf(polys));
  const local = polys.map((rings) => rings.map((ring) => ring.map(L.to)));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const rings of local) for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const ok = (p: Position) => local.some((rings) => inPolygon(p, rings) && (margin === 0 || edgeDistance(p, rings) >= margin));

  const cell = r / Math.SQRT2, gw = Math.ceil((x1 - x0) / cell) + 1, gh = Math.ceil((y1 - y0) / cell) + 1;
  if (gw * gh > 2e7) throw new RangeError('maplibre-trees: poissonDisk: the polygon is too large for this distance');
  const grid = new Int32Array(gw * gh).fill(-1);
  const pts: Position[] = [], active: number[] = [];
  const rnd = seededRandom(((o.seed ?? 0) ^ 0x5bd1e995) >>> 0);
  const gi = (p: Position) => Math.floor((p[0] - x0) / cell) + Math.floor((p[1] - y0) / cell) * gw;
  const clear = (p: Position) => {
    const cx = Math.floor((p[0] - x0) / cell), cy = Math.floor((p[1] - y0) / cell);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
      const j = grid[x + y * gw];
      if (j >= 0 && Math.hypot(pts[j][0] - p[0], pts[j][1] - p[1]) < r) return false;
    }
    return true;
  };
  const add = (p: Position) => { grid[gi(p)] = pts.length; active.push(pts.length); pts.push(p); };

  // Seeds drawn in the bounding box until `misses` in a row land nowhere new (inside, clear of the others)
  const misses = 200;
  for (let miss = 0; miss < misses;) {
    const s: Position = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
    if (!ok(s) || !clear(s)) { miss++; continue; }
    miss = 0;
    add(s);
    while (active.length) {
      const ai = Math.floor(rnd() * active.length), p = pts[active[ai]];
      let found = false;
      for (let t = 0; t < k; t++) {
        const a = rnd() * Math.PI * 2, d = r * (1 + rnd());
        const q: Position = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d];
        if (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1 || !ok(q) || !clear(q)) continue;
        add(q); found = true; break;
      }
      if (!found) { active[ai] = active[active.length - 1]; active.pop(); }
    }
  }

  // Thinned evenly: a seeded order, the first `want` kept (any subset keeps the distance)
  const area = local.reduce((s, rings) => s + ringArea(rings[0]) - rings.slice(1).reduce((h, rr) => h + ringArea(rr), 0), 0);
  let want = pts.length;
  if (o.density !== undefined) want = Math.min(want, Math.round((area / 10000) * o.density));
  if (o.max !== undefined) want = Math.min(want, Math.max(0, Math.floor(o.max)));
  const order = pts.map((_, i) => i);
  if (want < pts.length) {
    const key = pts.map((_, i) => hash01(i, 0x2545, o.seed ?? 0));
    order.sort((a, b) => key[a] - key[b] || a - b);
  }
  return order.slice(0, want).sort((a, b) => a - b).map((i) => L.from(pts[i][0], pts[i][1]));
}

/** Options of `plantTrees`: those of `poissonDisk` and the species to plant. */
export interface PlantOptions extends PoissonOptions {
  /** The species to plant and their weights (ids of the species catalog), e.g. { linden: 3, maple: 1 }. Default: only
   *  `generic`. */
  species?: Record<string, number>;
}

/** A park planted: the Poisson disk's points as GeoJSON Point features, each with a species (by weight, from its seed),
 *  its own seed, and `planted: true` (drawn by rule, no height: the layer draws the species' typical size). Pure. */
export function plantTrees(input: PolygonInput, o: PlantOptions) {
  const pts = poissonDisk(input, o);
  const mix = Object.entries(o.species ?? { generic: 1 }).filter(([, w]) => w > 0);
  if (!mix.length) throw new RangeError('maplibre-trees: plantTrees: give at least one species with a weight above 0');
  const total = mix.reduce((s, [, w]) => s + w, 0);
  const seed = o.seed ?? 0;
  return {
    type: 'FeatureCollection' as const,
    features: pts.map((p, i) => {
      let u = hash01(i, 0x51ed, seed) * total, species = mix[mix.length - 1][0];
      for (const [id, w] of mix) { if (u < w) { species = id; break; } u -= w; }
      return { type: 'Feature' as const, id: i, geometry: { type: 'Point' as const, coordinates: p }, properties: { species, seed: Math.floor(hash01(i, 0x5eed, seed) * 2 ** 31), planted: true } };
    }),
  };
}
