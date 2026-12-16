// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Errors look the same in every tool: a TypeError for the wrong kind, a RangeError for a value not allowed, the package first.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@orizont3d/maplibre-three-models', async (orig) => ({ ...(await orig<typeof import('@orizont3d/maplibre-three-models')>()), mapRenderer: () => ({}), releaseMapRenderer: () => {} }));
const { TreesLayer, dayOfYear, poissonDisk } = await import('../src/index.js');

const square = { type: 'Polygon' as const, coordinates: [[[23.59, 46.77], [23.6, 46.77], [23.6, 46.78], [23.59, 46.78], [23.59, 46.77]]] };

describe('errors', () => {
  it('the wrong kind is a TypeError, a value not allowed a RangeError; both name the package', () => {
    expect(() => new TreesLayer({} as never)).toThrow(TypeError);
    expect(() => poissonDisk(square, { minDistance: 0 })).toThrow(RangeError);
    expect(() => dayOfYear('soon')).toThrow(RangeError);
    for (const f of [() => new TreesLayer({} as never), () => poissonDisk(square, { minDistance: 0 }), () => dayOfYear('soon')]) expect(f).toThrow(/^maplibre-trees: /);
  });
});
