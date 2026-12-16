// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { barkColor, findSpecies, leafColor, shapePreset, SPECIES } from '../src/species.js';
import { PRESETS } from '../src/vendor/ez-tree/presets.js';

describe('species', () => {
  it('a record finds its species by id, common name, scientific name or genus; nothing for unknown or empty', () => {
    expect(findSpecies('linden')?.id).toBe('linden');
    expect(findSpecies('Silver birch')?.id).toBe('birch');
    expect(findSpecies('Acer platanoides')?.id).toBe('maple');
    expect(findSpecies('tilia x europaea')?.id).toBe('linden');
    expect(findSpecies("Populus nigra 'Italica'")?.id).toBe('poplar');
    expect(findSpecies('Ginkgo biloba')).toBeNull();
    expect(findSpecies('')).toBeNull();
    expect(findSpecies(null)).toBeNull();
  });

  it('a shape changes a copy of its base preset, never the preset itself', () => {
    const before = JSON.stringify(PRESETS.oak_medium);
    const p = shapePreset(SPECIES.oak.shape);
    expect((p.branch.angle as Record<number, number>)[1]).toBe(64);
    expect(JSON.stringify(PRESETS.oak_medium)).toBe(before);
  });

  it('the leaves turn from summer to autumn; the birch bark stays light', () => {
    const summer = leafColor(SPECIES.maple, 0, 0.5, 1), autumn = leafColor(SPECIES.maple, 1, 0.5, 1);
    expect(autumn[0]).toBeGreaterThan(summer[0] + 0.2);
    expect(barkColor(SPECIES.birch, 1)[0]).toBeGreaterThan(0.75);
  });
});
