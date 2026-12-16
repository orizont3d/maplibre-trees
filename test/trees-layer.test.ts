// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { fakeMap, fakeRenderer, mercatorView, squarePark, type FakeMap } from './helpers.js';
import { plantTrees } from '../src/placement.js';

const renderer = fakeRenderer();
vi.mock('@orizont3d/maplibre-three-models', async (orig) => ({
  ...(await orig<typeof import('@orizont3d/maplibre-three-models')>()),
  mapRenderer: () => renderer,
}));
const { TreesLayer } = await import('../src/trees-layer.js');
const { ManualClock } = await import('@orizont3d/maplibre-three-models');

const C: [number, number] = [11.39, 47.27];
const gl = {} as WebGL2RenderingContext;
const park = plantTrees(squarePark(C, 160), { minDistance: 9, seed: 1, species: { linden: 2, maple: 1, birch: 1 } });

type Layer = InstanceType<typeof TreesLayer>;
async function mounted(o: Partial<ConstructorParameters<typeof TreesLayer>[0]> = {}, map: FakeMap = fakeMap({ center: C })) {
  const layer = new TreesLayer({ id: 't', data: park, worker: 'off', reducedMotion: false, ...o });
  await layer.ready();
  layer.onAdd(map as unknown as MLMap, gl);
  return { layer, map };
}
const frame = (layer: Layer, h = 250, pitch = 0) => layer.render(gl, mercatorView(C, h, pitch));
const versions = (layer: Layer) => (layer as unknown as { slots: { leaves: { instanceMatrix: { version: number } } }[] }).slots.map((s) => s.leaves.instanceMatrix.version);

beforeEach(() => { renderer.render.mockClear(); });
afterEach(() => { vi.unstubAllGlobals(); });

/** A stand in for the browser's `prefers-reduced-motion: reduce`; `set` changes it and tells the listeners. */
function systemMotion(reduce: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>();
  const mq = {
    matches: reduce,
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => { listeners.add(l); },
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => { listeners.delete(l); },
  };
  vi.stubGlobal('window', { matchMedia: () => mq });
  return { listeners, set(on: boolean) { mq.matches = on; for (const l of [...listeners]) l({ matches: on }); } };
}

describe('TreesLayer', () => {
  it('grows the trees and draws them, a few draws for hundreds of trees', async () => {
    const { layer } = await mounted();
    frame(layer);
    const s = layer.stats();
    expect(s.trees).toBe(park.features.length);
    expect(s.trees).toBeGreaterThan(150);
    expect(s.full + s.card).toBe(s.trees);
    expect(s.draws).toBeLessThanOrEqual(2 * s.variants + 1);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(layer.summary().map((x) => x.species).sort()).toEqual(['birch', 'linden', 'maple']);
  });

  it('the same seed gives the same trees, shape for shape', async () => {
    const a = (await mounted()).layer, b = (await mounted()).layer;
    const geo = (l: Layer) => (l as unknown as { slots: { bark: { geometry: { getAttribute(n: string): { array: Float32Array } } } }[] }).slots.map((s) => Array.from(s.bark.geometry.getAttribute('position').array.slice(0, 60)));
    expect(geo(a)).toEqual(geo(b));
    expect(a.trees().map((t) => [t.rot, t.height])).toEqual(b.trees().map((t) => [t.rot, t.height]));
  });

  it('a tree is not drawn while its ground is unknown, and stands on it once the tile is in', async () => {
    const map = fakeMap({ center: C, dem: () => null });
    const { layer } = await mounted({}, map);
    frame(layer);
    expect(layer.stats().full + layer.stats().card).toBe(0);
    expect(layer.stats().waitingForGround).toBe(layer.stats().trees);
    map.state.dem = () => 412;
    map.fire('sourcedata', { sourceId: 'dem', tile: {} });
    frame(layer, 900);
    expect(layer.stats().waitingForGround).toBe(0);
    expect(layer.stats().full + layer.stats().card).toBe(layer.stats().trees);
    const full = (layer as unknown as { full: Float32Array }).full;
    expect(full[14]).toBe(412);
  });

  it('writes no instance buffer while the camera stands still, even with the wind and a season change', async () => {
    const clock = new ManualClock(0);
    const { layer, map } = await mounted({ clock, wind: 1 });
    frame(layer);
    const v0 = versions(layer);
    for (let i = 1; i < 5; i++) { clock.set(i); frame(layer); }
    layer.setSeason({ date: '2026-10-25' });
    frame(layer);
    expect(versions(layer)).toEqual(v0);
    expect(map.triggerRepaint).toHaveBeenCalled();
    expect((layer as unknown as { uniforms: { uTime: { value: number }; uAutumn: { value: number } } }).uniforms.uTime.value).toBe(4);
  });

  it('with reduced motion the wind is still and asks no new frame', async () => {
    const clock = new ManualClock(3);
    const { layer, map } = await mounted({ clock, wind: 1, reducedMotion: true, lod: false });
    frame(layer);
    map.triggerRepaint.mockClear();
    frame(layer);
    const u = (layer as unknown as { uniforms: { uTime: { value: number }; uWind: { value: number } } }).uniforms;
    expect(u.uWind.value).toBe(0);
    expect(u.uTime.value).toBe(0);
    expect(map.triggerRepaint).not.toHaveBeenCalled();
    layer.setReducedMotion(false);
    frame(layer);
    expect(u.uWind.value).toBe(1);
  });

  it('keeps an override of reduced motion when the layer is removed and added again', async () => {
    const layer = new TreesLayer({ id: 't', data: park, worker: 'off' });
    await layer.ready();
    const system = systemMotion(false), map = fakeMap({ center: C }) as unknown as MLMap;
    layer.onAdd(map, gl);
    layer.setReducedMotion(true);
    layer.onRemove();
    layer.onAdd(map, gl);
    expect(system.listeners.size).toBe(0);
    system.set(true);
    system.set(false);
    expect(layer.reducedMotion).toBe(true);
    layer.setReducedMotion(false);
    layer.onRemove();
    system.set(true);
    layer.onAdd(map, gl);
    expect(layer.reducedMotion).toBe(false);
    layer.onRemove();
  });

  it("with 'auto' a layer added again follows the system setting as it is then, with one listener", async () => {
    const layer = new TreesLayer({ id: 't', data: park, worker: 'off' });
    await layer.ready();
    const system = systemMotion(false), map = fakeMap({ center: C }) as unknown as MLMap;
    layer.onAdd(map, gl);
    expect(system.listeners.size).toBe(1);
    layer.onRemove();
    expect(system.listeners.size).toBe(0);
    system.set(true);
    layer.onAdd(map, gl);
    expect(system.listeners.size).toBe(1);
    expect(layer.reducedMotion).toBe(true);
    system.set(false);
    expect(layer.reducedMotion).toBe(false);
    layer.onRemove();
  });

  it('the season follows the date and the hemisphere, through the uniforms only', async () => {
    const { layer } = await mounted({ season: { date: '2026-07-15' } });
    expect(layer.getSeason().leaf).toBe(1);
    layer.setSeason({ date: '2026-01-20' });
    expect(layer.getSeason().leaf).toBe(0);
    layer.setSeason({ date: '2026-01-20', hemisphere: 'south' });
    expect(layer.getSeason().leaf).toBe(1);
    layer.setSeason({ leaf: 0.5, autumn: 1 });
    expect(layer.getSeason()).toMatchObject({ leaf: 0.5, autumn: 1 });
  });

  it('far trees become cards and near ones full as the camera comes down', async () => {
    const { layer } = await mounted({ lod: { fullPx: 56 } });
    frame(layer, 4000);
    const far = layer.stats();
    frame(layer, 120, 60);
    const near = layer.stats();
    expect(far.card).toBeGreaterThan(far.full);
    expect(near.full).toBeGreaterThan(0);
  });

  it('a crown diameter from the data sets the tree\'s width', async () => {
    const data = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: C }, properties: { species: 'oak', height: 20, crown_diameter: 16 } }] };
    const { layer } = await mounted({ data, lod: false });
    frame(layer);
    const full = (layer as unknown as { full: Float32Array }).full;
    const sx = Math.hypot(full[0], full[1], full[2]), slot = (layer as unknown as { slots: { hw: number }[] }).slots[0];
    expect(sx * slot.hw * 2).toBeCloseTo(16, 4);
    expect(full[10]).toBeCloseTo(20, 4);
  });

  it('refuses a missing id or a negative wind; reports skipped features', async () => {
    expect(() => new TreesLayer({} as never)).toThrow(/id/);
    expect(() => new TreesLayer({ id: 'x', wind: -1 })).toThrow(/wind/);
    const layer = new TreesLayer({ id: 'x', worker: 'off', data: [{ geometry: { type: 'Point', coordinates: [1, 200] } }] });
    const ready = vi.fn();
    layer.on('ready', ready);
    await layer.ready();
    expect(layer.skippedFeatures()).toEqual([{ index: 0, reason: 'coordinates out of range' }]);
  });
});
