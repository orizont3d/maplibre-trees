// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// A setData that a newer one replaced while it was growing ends quietly, also when its growing failed: only the
// current trees can report an error.
import { describe, expect, it, vi } from 'vitest';
import { fakeRenderer, squarePark } from './helpers.js';
import { plantTrees } from '../src/placement.js';

const renderer = fakeRenderer();
vi.mock('@orizont3d/maplibre-three-models', async (orig) => ({
  ...(await orig<typeof import('@orizont3d/maplibre-three-models')>()),
  mapRenderer: () => renderer,
}));
let failures = 0;
vi.mock('../src/grow.js', async (orig) => {
  const real = await orig<typeof import('../src/grow.js')>();
  return { ...real, growArrays: (o: Parameters<typeof real.growArrays>[0]) => { if (failures > 0) { failures--; throw new Error('grow failed'); } return real.growArrays(o); } };
});
const { TreesLayer } = await import('../src/trees-layer.js');

const C: [number, number] = [11.39, 47.27];
const park = plantTrees(squarePark(C, 60), { minDistance: 12, seed: 1, species: { linden: 1 } });

describe('TreesLayer generations', () => {
  it('an error of a replaced setData is not reported; the current trees load', async () => {
    failures = 1;
    const layer = new TreesLayer({ id: 't', worker: 'off', reducedMotion: false });
    const errors = vi.fn(), ready = vi.fn();
    layer.on('error', errors); layer.on('ready', ready);
    const old = layer.setData(park);
    const current = layer.setData(park.features.slice(0, 3));
    await expect(old).resolves.toBeUndefined();
    await current;
    expect(errors).not.toHaveBeenCalled();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(layer.trees()).toHaveLength(3);
  });
  it('the current setData still reports its own error', async () => {
    failures = 1;
    const layer = new TreesLayer({ id: 't', worker: 'off', reducedMotion: false });
    const errors = vi.fn();
    layer.on('error', errors);
    await expect(layer.setData(park.features.slice(0, 2))).rejects.toThrow(/grow failed/);
    expect(errors).toHaveBeenCalledTimes(1);
  });
});
