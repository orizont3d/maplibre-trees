// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { readTrees } from '../src/points.js';

const pt = (lng: number, lat: number, properties: Record<string, unknown> = {}, id?: string | number) => ({ type: 'Feature' as const, ...(id !== undefined ? { id } : {}), geometry: { type: 'Point' as const, coordinates: [lng, lat] }, properties });

describe('reading tree points', () => {
  it('takes species, height, crown and seed from the properties', () => {
    const { trees, skipped } = readTrees({ type: 'FeatureCollection', features: [pt(11.39, 47.27, { species: 'Tilia cordata', height: 14, crown_diameter: 9, seed: 5 })] });
    expect(skipped).toEqual([]);
    expect(trees[0]).toMatchObject({ lng: 11.39, lat: 47.27, height: 14, heightFromData: true, crown: 9, speciesFromData: 'Tilia cordata' });
    expect(trees[0].species.id).toBe('linden');
  });

  it('a missing value stays missing: no height drawn from the species range and said so; no crown is null', () => {
    const { trees } = readTrees([pt(11.39, 47.27, { species: 'oak' })]);
    expect(trees[0].heightFromData).toBe(false);
    expect(trees[0].height).toBeGreaterThanOrEqual(16); expect(trees[0].height).toBeLessThanOrEqual(26);
    expect(trees[0].crown).toBeNull();
    expect(readTrees([pt(11.39, 47.27, { species: 'oak' })], { missingHeight: 'skip' }).trees).toEqual([]);
  });

  it('an unknown species is the generic tree; a wrong value is skipped with its reason, not fixed', () => {
    const { trees, skipped } = readTrees([pt(11.39, 47.27, { species: 'Ginkgo biloba' }), pt(11.39, 47.27, { height: -3 }), pt(11.39, 95), pt(11.39, 47.27, { crown_diameter: 'wide' }), { geometry: null }]);
    expect(trees.map((t) => t.species.id)).toEqual(['generic']);
    expect(skipped.map((s) => s.reason)).toEqual(['height is not above 0', 'coordinates out of range', 'crown diameter is not above 0', 'not a Point']);
  });

  it('a tree keeps its seed (and so its look) from its id or place; the layer seed changes all of them', () => {
    const a = readTrees([pt(11.39, 47.27, {}, 'tree-1'), pt(11.3901, 47.27)]).trees, b = readTrees([pt(11.39, 47.27, {}, 'tree-1'), pt(11.3901, 47.27)]).trees;
    expect(a.map((t) => [t.seed, t.rot, t.shade])).toEqual(b.map((t) => [t.seed, t.rot, t.shade]));
    const c = readTrees([pt(11.39, 47.27, {}, 'tree-1')], { seed: 2 }).trees;
    expect(c[0].seed).not.toBe(a[0].seed);
  });

  it('an id of null is no id: such trees take their seed from their place, not all the same one', () => {
    const nulls = readTrees([pt(11.39, 47.27, {}, null as never), pt(11.3901, 47.27, {}, null as never)]).trees;
    const none = readTrees([pt(11.39, 47.27), pt(11.3901, 47.27)]).trees;
    expect(nulls.map((t) => t.seed)).toEqual(none.map((t) => t.seed));
    expect(nulls[0].seed).not.toBe(nulls[1].seed);
  });

  it('reads other property names when told', () => {
    const { trees } = readTrees([pt(11.39, 47.27, { genus_species: 'Betula pendula', h_m: '11.5' })], { properties: { species: 'genus_species', height: 'h_m' } });
    expect(trees[0].species.id).toBe('birch');
    expect(trees[0].height).toBe(11.5);
  });
});
