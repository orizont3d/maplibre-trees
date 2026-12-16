// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The tree species: each one an ez-tree preset changed toward the species' habit, with its colors and typical
// heights. The shapes are illustrative (a procedural tree is not a survey of a real one). Pure data, no Three.js.
//
//   linden          Tilia cordata / tomentosa      dense rounded crown, straight trunk         yellow in autumn
//   maple           Acer platanoides               round and wide, dense                       golden yellow
//   horse-chestnut  Aesculus hippocastanum         tall oval to conic, very dense, big leaves  rusty brown
//   birch           Betula pendula                 slender, white bark                         yellow, thin crown
//   poplar          Populus nigra 'Italica'        columnar, branches close to the trunk       yellow-green
//   hornbeam        Carpinus betulus               narrow oval, fine dense twigs               dark olive
//   oak             Quercus robur / cerris         broad, open, gnarled limbs                  late, olive to brown
//   black-locust    Robinia pseudoacacia           sparse, irregular, crooked limbs            olive yellow-green
//   generic         (no species known)             a plain neutral crown                       neutral gray-green
import { PRESETS } from './vendor/ez-tree/presets.js';

type Num = Record<number, number>;
/** The name of a generator preset a species shape starts from (a key of `PRESETS`). */
export type BasePreset = keyof typeof PRESETS;

/** How a species changes its base preset. */
export interface SpeciesShape {
  /** The preset the shape starts from. */
  base: BasePreset;
  /** Changes to the preset's branch options, each keyed by branch level (0 = the trunk), and the force's strength. */
  branch?: { angle?: Num; children?: Num; length?: Num; radius?: Num; start?: Num; gnarliness?: Num; taper?: Num; force?: { strength: number } };
  /** Changes to the preset's leaf options. */
  leaves?: { count?: number; size?: number; angle?: number; start?: number; sizeVariance?: number };
}

/** A tree species: its names, shape, colors and typical heights. */
export interface TreeSpecies {
  /** The key the layer and the data use. */
  id: string;
  /** The scientific name it was shaped after (a data record may use it, matched case-insensitively). */
  latin: string;
  /** The common name (a data record may use it, matched case-insensitively). */
  name: string;
  /** The genus: a record naming another species of it that the catalog does not have gets this species. */
  genus: string;
  /** Other names a data record may use for it (matched case-insensitively). */
  matches: string[];
  /** How the species changes its base preset. */
  shape: SpeciesShape;
  /** The bark color, sRGB hex. */
  bark: string;
  /** The summer leaf color, sRGB hex. */
  summer: string;
  /** The autumn leaf color, sRGB hex. */
  autumn: string;
  /** Typical heights in a street or a park, meters [low, high]: drawn when a record has no height (illustrative). */
  height: [number, number];
  /** How much light passes through the leaves against the sun, 0..1. */
  transl: number;
}

const sp = (s: TreeSpecies) => s;

/** The built-in species catalog by id: linden, maple, horse-chestnut, birch, poplar, hornbeam, oak, black-locust, and
 *  generic (drawn when no species matches). */
export const SPECIES: Record<string, TreeSpecies> = {
  linden: sp({ id: 'linden', latin: 'Tilia', name: 'Linden', genus: 'Tilia', matches: ['Tilia cordata', 'Tilia tomentosa', 'Tilia platyphyllos', 'lime', 'basswood'],
    bark: '#5d5246', summer: '#58803a', autumn: '#c2a83a', height: [12, 20], transl: 0.55,
    shape: { base: 'oak_medium', branch: { angle: { 1: 48, 2: 50, 3: 34 }, children: { 0: 7, 1: 4, 2: 3 }, gnarliness: { 0: 0.03, 1: 0.05, 2: 0.08, 3: 0.08 }, start: { 1: 0.32, 2: 0.08, 3: 0.12 }, force: { strength: 0.004 } }, leaves: { count: 20, size: 2.1 } } }),
  maple: sp({ id: 'maple', latin: 'Acer platanoides', name: 'Norway maple', genus: 'Acer', matches: ['Acer platanoides', 'Acer pseudoplatanus', 'Acer campestre'],
    bark: '#3f3a34', summer: '#4f7a33', autumn: '#ecb72b', height: [10, 17], transl: 0.6,
    shape: { base: 'ash_medium', branch: { angle: { 1: 62, 2: 48, 3: 40 }, children: { 0: 8, 1: 4, 2: 3 }, length: { 0: 28, 1: 32, 2: 12 }, start: { 1: 0.5, 2: 0.25, 3: 0 }, gnarliness: { 0: 0.02, 1: 0.08, 2: 0.1, 3: 0.08 }, force: { strength: 0.02 } }, leaves: { count: 16, size: 3.4, start: 0.3 } } }),
  'horse-chestnut': sp({ id: 'horse-chestnut', latin: 'Aesculus hippocastanum', name: 'Horse chestnut', genus: 'Aesculus', matches: ['Aesculus hippocastanum', 'Aesculus x carnea'],
    bark: '#3b322b', summer: '#4a6e2c', autumn: '#50321e', height: [12, 19], transl: 0.35,
    shape: { base: 'oak_medium', branch: { angle: { 1: 42, 2: 45, 3: 32 }, children: { 0: 8, 1: 4, 2: 3 }, length: { 0: 46, 1: 15, 2: 9 }, start: { 1: 0.2, 2: 0.08, 3: 0.12 }, gnarliness: { 0: 0.02, 1: 0.03, 2: 0.05, 3: 0.08 }, force: { strength: 0.015 } }, leaves: { count: 15, size: 3.6 } } }),
  birch: sp({ id: 'birch', latin: 'Betula pendula', name: 'Silver birch', genus: 'Betula', matches: ['Betula pendula', 'Betula pubescens'],
    bark: '#d9d4c8', summer: '#6b9440', autumn: '#d2b84a', height: [9, 16], transl: 0.7,
    shape: { base: 'aspen_medium', branch: { angle: { 1: 48, 2: 40, 3: 20 }, children: { 0: 9, 1: 4, 2: 3 }, radius: { 0: 0.55, 1: 0.35, 2: 0.6, 3: 0.6 }, force: { strength: -0.035 } }, leaves: { count: 14, size: 1.6, start: 0.2 } } }),
  poplar: sp({ id: 'poplar', latin: "Populus nigra 'Italica'", name: 'Lombardy poplar', genus: 'Populus', matches: ['Populus nigra', 'Populus nigra Italica', 'Populus alba', 'Populus tremula', 'aspen'],
    bark: '#5a564d', summer: '#5a8538', autumn: '#b7ad45', height: [18, 26], transl: 0.6,
    shape: { base: 'aspen_medium', branch: { angle: { 1: 16, 2: 18, 3: 10 }, children: { 0: 12, 1: 3, 2: 3 }, length: { 0: 50, 1: 9, 2: 6, 3: 1 }, start: { 1: 0.12, 2: 0.3, 3: 0 }, force: { strength: 0.05 } }, leaves: { count: 12, size: 1.9, angle: 20 } } }),
  hornbeam: sp({ id: 'hornbeam', latin: 'Carpinus betulus', name: 'Hornbeam', genus: 'Carpinus', matches: ['Carpinus betulus'],
    bark: '#4a4640', summer: '#4f7d36', autumn: '#766337', height: [10, 15], transl: 0.5,
    shape: { base: 'oak_medium', branch: { angle: { 1: 24, 2: 32, 3: 26 }, children: { 0: 9, 1: 4, 2: 3 }, length: { 0: 50, 1: 10, 2: 7.5 }, start: { 1: 0.28, 2: 0.08, 3: 0.12 }, gnarliness: { 0: 0.02, 1: 0.03, 2: 0.05, 3: 0.06 }, force: { strength: 0.06 } }, leaves: { count: 22, size: 1.6 } } }),
  oak: sp({ id: 'oak', latin: 'Quercus robur', name: 'Oak', genus: 'Quercus', matches: ['Quercus robur', 'Quercus cerris', 'Quercus petraea', 'Quercus rubra'],
    bark: '#4a4036', summer: '#4c6f2e', autumn: '#8f7a3a', height: [16, 26], transl: 0.35,
    shape: { base: 'oak_medium', branch: { angle: { 1: 64, 2: 58, 3: 36 }, children: { 0: 6, 1: 4, 2: 3 }, gnarliness: { 0: 0.06, 1: -0.2, 2: -0.2, 3: 0.12 }, start: { 1: 0.3, 2: 0.06, 3: 0.12 }, radius: { 0: 1.7, 1: 1.0, 2: 0.72, 3: 1.2 }, force: { strength: -0.02 } }, leaves: { count: 16, size: 2.6 } } }),
  'black-locust': sp({ id: 'black-locust', latin: 'Robinia pseudoacacia', name: 'Black locust', genus: 'Robinia', matches: ['Robinia pseudoacacia', 'false acacia'],
    bark: '#453b33', summer: '#6e8f3e', autumn: '#858a08', height: [12, 20], transl: 0.65,
    shape: { base: 'ash_medium', branch: { angle: { 1: 52, 2: 48, 3: 38 }, children: { 0: 6, 1: 4, 2: 3 }, gnarliness: { 0: 0.07, 1: 0.12, 2: 0.14, 3: 0.1 }, start: { 1: 0.38, 2: 0.1, 3: 0.1 }, force: { strength: 0.006 } }, leaves: { count: 24, size: 1.3 } } }),
  generic: sp({ id: 'generic', latin: '', name: 'Tree', genus: '', matches: [],
    bark: '#433d36', summer: '#55704a', autumn: '#a08a45', height: [8, 14], transl: 0.5,
    shape: { base: 'ash_medium', branch: { angle: { 1: 45, 2: 45, 3: 40 }, children: { 0: 6, 1: 4, 2: 3 }, gnarliness: { 0: 0, 1: 0.04, 2: 0.05, 3: 0.05 }, start: { 1: 0.4, 2: 0.15, 3: 0 }, force: { strength: 0.01 } }, leaves: { count: 14, size: 2.8, sizeVariance: 0.3 } } }),
};

/** The ids of the built-in species, in the catalog's order. */
export const SPECIES_IDS = Object.keys(SPECIES);

const norm = (s: string) => s.toLowerCase().replace(/['"’]/g, '').replace(/[\s_-]+/g, ' ').trim();

/** The species a record names, from a catalog: by id, scientific name, common name or genus (case-insensitive); the
 *  genus matches when the record's own species is not in the catalog ("Tilia x europaea" is a linden). Null when nothing
 *  matches (the layer then draws the `generic` tree). */
export function findSpecies(name: string | null | undefined, catalog: Record<string, TreeSpecies> = SPECIES): TreeSpecies | null {
  if (typeof name !== 'string' || !name.trim()) return null;
  const n = norm(name);
  const all = Object.values(catalog);
  const exact = all.find((s) => norm(s.id) === n || norm(s.name) === n || (s.latin && norm(s.latin) === n) || s.matches.some((m) => norm(m) === n));
  if (exact) return exact;
  const genus = n.split(' ')[0];
  return all.find((s) => s.genus && norm(s.genus) === genus) ?? null;
}

/** A shape's options: its base preset (a deep copy) with the shape's changes. */
export function shapePreset(shape: SpeciesShape): { seed: number; type: 'deciduous' | 'evergreen'; branch: Record<string, unknown>; leaves: Record<string, unknown> } {
  const base = PRESETS[shape.base];
  if (!base) throw new RangeError(`maplibre-trees: unknown base preset "${shape.base}"`);
  const p = JSON.parse(JSON.stringify(base)) as { seed: number; type: 'deciduous' | 'evergreen'; branch: Record<string, unknown>; leaves: Record<string, unknown> };
  for (const [k, v] of Object.entries(shape.branch ?? {})) {
    if (k === 'force') (p.branch.force as { strength: number }).strength = (v as { strength: number }).strength;
    else p.branch[k] = { ...(p.branch[k] as Num), ...(v as Num) };
  }
  Object.assign(p.leaves, shape.leaves ?? {});
  return p;
}

const parse = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new RangeError(`maplibre-trees: not a #rrggbb color: ${hex}`);
  const v = parseInt(m[1], 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};

/** A tree's leaf color (sRGB components 0..1) at `autumn` 0 (summer) .. 1 (full autumn color), each tree turning a
 *  little earlier or later by its hash `h` (0..1), times its shade (about 0.82..1.18). */
export function leafColor(s: Pick<TreeSpecies, 'summer' | 'autumn'>, autumn: number, h: number, shade: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, autumn + (h - 0.5) * 0.6)), a = parse(s.summer), b = parse(s.autumn);
  return [0, 1, 2].map((i) => Math.min(1, (a[i] + (b[i] - a[i]) * t) * shade)) as [number, number, number];
}

/** A tree's bark color (sRGB 0..1), a little lighter or darker with its shade. */
export const barkColor = (s: Pick<TreeSpecies, 'bark'>, shade: number): [number, number, number] =>
  parse(s.bark).map((c) => Math.min(1, c * (0.9 + (0.2 * (shade - 0.82)) / 0.36))) as [number, number, number];

/** The fresh spring green the leaves turn toward in spring. */
export const FRESH_LEAF = '#9ccf5a';

/** sRGB hex to components 0..1. */
export const hexToRgb = parse;
