// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { areaM2, inPolygon, localMeters, plantTrees, poissonDisk, polygonsOf, type Position } from '../src/placement.js';
import { squarePark } from './helpers.js';

const C: [number, number] = [11.39, 47.27];
const L = localMeters(C);

/** The least distance between two points, meters. */
function minGap(pts: Position[]): number {
  const m = pts.map((p) => L.to(p));
  let d = Infinity;
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) d = Math.min(d, Math.hypot(m[i][0] - m[j][0], m[i][1] - m[j][1]));
  return d;
}

/** An L-shaped park (concave) with a square pond (hole), in local meters turned to lng / lat. */
const lShape = (() => {
  const ring = (pts: [number, number][]) => pts.map(([x, y]) => L.from(x, y));
  return {
    type: 'Polygon' as const,
    coordinates: [
      ring([[0, 0], [200, 0], [200, 60], [60, 60], [60, 200], [0, 200], [0, 0]]),
      ring([[10, 10], [40, 10], [40, 40], [10, 40], [10, 10]]),
    ],
  };
})();

describe('Poisson disk planting', () => {
  it('keeps the least distance between every two trees', () => {
    const pts = poissonDisk(squarePark(C, 300), { minDistance: 8, seed: 1 });
    expect(pts.length).toBeGreaterThan(500);
    expect(minGap(pts)).toBeGreaterThanOrEqual(8 - 1e-6);
  });

  it('puts every tree inside the polygon, none in its hole, and fills the concave arm', () => {
    const pts = poissonDisk(lShape, { minDistance: 6, seed: 2 });
    const rings = polygonsOf(lShape)[0];
    for (const p of pts) expect(inPolygon(p, rings)).toBe(true);
    const local = pts.map((p) => L.to(p));
    expect(local.some(([x, y]) => x < 60 && y > 150)).toBe(true);
    expect(local.some(([x, y]) => x > 150 && y < 60)).toBe(true);
    expect(local.some(([x, y]) => x > 11 && x < 39 && y > 11 && y < 39)).toBe(false);
  });

  it('fills every part of a MultiPolygon', () => {
    const a = squarePark(C, 80), b = squarePark([C[0] + 0.01, C[1]], 80);
    const pts = poissonDisk({ type: 'MultiPolygon', coordinates: [a, b] }, { minDistance: 7, seed: 3 });
    expect(pts.some((p) => p[0] < C[0] + 0.005)).toBe(true);
    expect(pts.some((p) => p[0] > C[0] + 0.005)).toBe(true);
  });

  it('the same seed gives the same trees, another seed others', () => {
    const a = poissonDisk(squarePark(C, 120), { minDistance: 7, seed: 5 }), b = poissonDisk(squarePark(C, 120), { minDistance: 7, seed: 5 });
    const c = poissonDisk(squarePark(C, 120), { minDistance: 7, seed: 6 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('thins to the density (trees per hectare), still apart and inside; keeps a margin from the edges', () => {
    const park = squarePark(C, 200);
    const area = areaM2({ type: 'Polygon', coordinates: park });
    expect(area).toBeGreaterThan(39000); expect(area).toBeLessThan(41000);
    const pts = poissonDisk(park, { minDistance: 5, density: 100, seed: 9 });
    expect(pts.length).toBe(Math.round((area / 10000) * 100));
    expect(minGap(pts)).toBeGreaterThanOrEqual(5 - 1e-6);
    const inner = poissonDisk(park, { minDistance: 5, margin: 10, seed: 9 }).map((p) => L.to(p));
    for (const [x, y] of inner) { expect(Math.abs(x)).toBeLessThanOrEqual(90 + 0.01); expect(Math.abs(y)).toBeLessThanOrEqual(90 + 0.01); }
  });

  it('refuses a missing distance or a polygon without a ring', () => {
    expect(() => poissonDisk(squarePark(C, 50), { minDistance: 0 })).toThrow(/minDistance/);
    expect(() => poissonDisk({ type: 'Polygon', coordinates: [[[0, 0], [1, 1]]] }, { minDistance: 5 })).toThrow(/ring/);
  });

  it('plants a species mix as GeoJSON points with seeds, marked as planted', () => {
    const fc = plantTrees(squarePark(C, 150), { minDistance: 8, seed: 4, species: { linden: 3, maple: 1 } });
    const kinds = new Set(fc.features.map((f) => f.properties.species));
    expect([...kinds].sort()).toEqual(['linden', 'maple']);
    const lindens = fc.features.filter((f) => f.properties.species === 'linden').length / fc.features.length;
    expect(lindens).toBeGreaterThan(0.6); expect(lindens).toBeLessThan(0.9);
    expect(fc.features.every((f) => f.properties.planted && Number.isInteger(f.properties.seed))).toBe(true);
    expect(plantTrees(squarePark(C, 150), { minDistance: 8, seed: 4, species: { linden: 3, maple: 1 } })).toEqual(fc);
  });
});
