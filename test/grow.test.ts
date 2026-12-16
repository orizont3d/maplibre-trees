// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { crownNormals, growArrays, halfWidthOf, toGeometry, transferables, variantOptions } from '../src/grow.js';
import { SPECIES, SPECIES_IDS } from '../src/species.js';
import { generateTree, optionsFrom, RNG } from '../src/vendor/ez-tree/generator.js';
import { PRESETS } from '../src/vendor/ez-tree/presets.js';

const tris = (g: { position: Float32Array; index: ArrayLike<number> | null }) => (g.index ? g.index.length : g.position.length / 3) / 3;
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);

describe('the generator', () => {
  it('its random sequence is fixed by the seed', () => {
    const a = new RNG(42), b = new RNG(42), c = new RNG(43);
    const sa = Array.from({ length: 5 }, () => a.random()), sb = Array.from({ length: 5 }, () => b.random()), sc = Array.from({ length: 5 }, () => c.random());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    for (const v of sa) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });

  it('the same seed grows the same tree, another seed another tree', () => {
    const one = generateTree(optionsFrom({ ...PRESETS.oak_small, seed: 7 })), two = generateTree(optionsFrom({ ...PRESETS.oak_small, seed: 7 }));
    const other = generateTree(optionsFrom({ ...PRESETS.oak_small, seed: 8 }));
    expect(same(one.branches.getAttribute('position').array, two.branches.getAttribute('position').array)).toBe(true);
    expect(same(one.leaves.getAttribute('position').array, two.leaves.getAttribute('position').array)).toBe(true);
    expect(same(one.branches.getAttribute('position').array, other.branches.getAttribute('position').array)).toBe(false);
  });
});

describe('growing variants', () => {
  it('each species grows deterministically, z up, foot at 0, top at 1; full is heavier than lite', () => {
    for (const id of SPECIES_IDS) {
      const o = variantOptions(SPECIES[id].shape, 3);
      const a = growArrays(o), b = growArrays(variantOptions(SPECIES[id].shape, 3));
      expect(same(a.bark.position, b.bark.position)).toBe(true);
      expect(same(a.leaves.position, b.leaves.position)).toBe(true);
      const g = toGeometry(a.bark), l = toGeometry(a.leaves);
      expect(Math.max(g.boundingBox!.max.z, l.boundingBox!.max.z)).toBeCloseTo(1, 5);
      expect(g.boundingBox!.min.z).toBeGreaterThan(-0.05);
      const full = growArrays(variantOptions(SPECIES[id].shape, 3, 'full'));
      expect(tris(full.bark) + tris(full.leaves)).toBeGreaterThan(tris(a.bark) + tris(a.leaves));
      expect(a.leaves.ao?.length).toBe(a.leaves.position.length / 3);
    }
  });

  it('another seed grows another shape of the same species', () => {
    const a = growArrays(variantOptions(SPECIES.linden.shape, 1)), b = growArrays(variantOptions(SPECIES.linden.shape, 2));
    expect(same(a.bark.position, b.bark.position)).toBe(false);
  });

  it('the worker path (structured clone, rebuilt) gives the same geometry', () => {
    const a = growArrays(variantOptions(SPECIES.maple.shape, 5)), cloned = structuredClone(a);
    const g = toGeometry(cloned.bark);
    expect(same(g.getAttribute('position').array, a.bark.position)).toBe(true);
    expect(same(g.index!.array, a.bark.index!)).toBe(true);
    expect(transferables(a).length).toBeGreaterThanOrEqual(7);
  });

  it('the poplar is narrower than the horse chestnut (its habit)', () => {
    const w = (id: string) => halfWidthOf(growArrays(variantOptions(SPECIES[id].shape, 8)));
    expect(w('poplar')).toBeLessThan(w('horse-chestnut') * 0.7);
  });

  it('crown normals point out of the crown and up, unit length; occlusion in [0.4, 1]', () => {
    const g = { position: new Float32Array([1, 0, 0.5, -1, 0, 0.5, 0, 0, 1, 0, 0, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: null, index: null } as Parameters<typeof crownNormals>[0];
    crownNormals(g);
    expect(g.normal![0]).toBeGreaterThan(0.5); expect(g.normal![3]).toBeLessThan(-0.5);
    for (let i = 0; i < 4; i++) expect(Math.hypot(g.normal![i * 3], g.normal![i * 3 + 1], g.normal![i * 3 + 2])).toBeCloseTo(1, 5);
    for (const v of g.ao!) { expect(v).toBeGreaterThanOrEqual(0.4); expect(v).toBeLessThanOrEqual(1); }
  });
});
