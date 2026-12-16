// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Growing a tree variant as plain arrays: the same code on the main thread and in a worker (grow-worker.ts), so the
// geometry is the same either way. A species' preset, made lighter for thousands of trees ('lite') or kept as its
// author made it ('full'), grown from a seed, turned z up and brought to a height of 1 (its foot at 0).
import * as THREE from 'three';
import { generateTree, optionsFrom, type GeneratorOptions } from './vendor/ez-tree/generator.js';
import { shapePreset, type SpeciesShape } from './species.js';

/** How finely a variant is grown: 'lite' (fewer branch sections and segments, fewer and larger leaves, one card a leaf)
 *  for thousands of trees, or 'full' (the preset's detail with the branch sections and segments capped, two crossed
 *  cards a leaf). */
export type Detail = 'lite' | 'full';

/** The generator's options for a species shape, a seed and a detail. Plain data (it crosses to a worker). */
export function variantOptions(shape: SpeciesShape, seed: number, detail: Detail = 'lite'): GeneratorOptions {
  const p = shapePreset(shape);
  p.seed = (p.seed + Math.round(seed) * 7919) % 65536;
  const o = optionsFrom(p as unknown as Record<string, unknown>);
  const b = o.branch;
  if (detail === 'full') {
    // The branches capped (rounder limbs cost the most and show least): about 5-10 thousand triangles a tree
    const capS = [10, 6, 4, 2], capG = [8, 5, 4, 3];
    for (const k of Object.keys(b.sections).map(Number)) b.sections[k] = Math.min(capS[k] ?? 2, b.sections[k]);
    for (const k of Object.keys(b.segments).map(Number)) b.segments[k] = Math.min(capG[k] ?? 3, b.segments[k]);
    o.leaves.billboard = 'double';
  } else {
    for (const k of Object.keys(b.sections).map(Number)) b.sections[k] = k === 0 ? Math.max(4, Math.ceil(b.sections[k] * 0.5)) : Math.min(k === 1 ? 4 : 2, Math.max(2, Math.ceil(b.sections[k] * 0.5)));
    for (const k of Object.keys(b.segments).map(Number)) b.segments[k] = Math.max(3, Math.min(k === 0 ? 5 : 3, b.segments[k]));
    o.leaves.count = Math.max(4, Math.round(o.leaves.count * 0.6));
    o.leaves.size *= 1.3;
    o.leaves.billboard = 'single';
  }
  return o;
}

/** One geometry's arrays (what crosses to and from the worker, transferable). `ao`: the leaves' crown occlusion. */
export interface GeoArrays {
  /** Vertex positions, x y z per vertex. */
  position: Float32Array;
  /** Vertex normals, x y z per vertex; null when the geometry has none. */
  normal: Float32Array | null;
  /** Texture coordinates, u v per vertex; null when the geometry has none. */
  uv: Float32Array | null;
  /** Triangle indices; null for a geometry without an index. */
  index: Uint32Array | Uint16Array | null;
  /** The leaves' crown occlusion, one number per vertex (from `crownNormals`); absent on the bark. */
  ao?: Float32Array | null
}
/** A variant's two geometries as arrays. */
export interface GrownArrays {
  /** The trunk and the branches. */
  bark: GeoArrays;
  /** The leaf cards. */
  leaves: GeoArrays
}

const arraysOf = (g: THREE.BufferGeometry): GeoArrays => ({
  position: g.getAttribute('position').array as Float32Array,
  normal: (g.getAttribute('normal')?.array as Float32Array | undefined) ?? null,
  uv: (g.getAttribute('uv')?.array as Float32Array | undefined) ?? null,
  index: (g.index?.array as Uint32Array | Uint16Array | undefined) ?? null,
});

/** The leaf cards' normals bent out from the crown's middle and up to the sky, so a crown shades as one volume (a lit
 *  side and a shadow side) instead of a cloud of flat cards; and a per-vertex occlusion `ao` (about 0.46 in the
 *  crown's heart and low under it, 1 on its skin). In place, on z-up arrays. */
export function crownNormals(leaves: GeoArrays): void {
  const p = leaves.position, n = leaves.normal, cnt = p.length / 3;
  if (!cnt) { leaves.ao = new Float32Array(0); return; }
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < cnt; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  const rx = Math.max(1e-3, (x1 - x0) / 2), ry = Math.max(1e-3, (y1 - y0) / 2), rz = Math.max(1e-3, (z1 - z0) / 2);
  const out = n ?? new Float32Array(p.length), ao = new Float32Array(cnt);
  for (let i = 0; i < cnt; i++) {
    const dx = (p[i * 3] - cx) / rx, dy = (p[i * 3 + 1] - cy) / ry, dz = (p[i * 3 + 2] - cz) / rz, d = Math.hypot(dx, dy, dz) || 1;
    let fx = n ? n[i * 3] : 0, fy = n ? n[i * 3 + 1] : 0, fz = n ? n[i * 3 + 2] : 1;
    // the card's face turned to the outside (a card's back is the same leaf)
    if (fx * dx + fy * dy + fz * dz < 0) { fx = -fx; fy = -fy; fz = -fz; }
    const ox = (0.72 * dx) / d + 0.28 * fx, oy = (0.72 * dy) / d + 0.28 * fy, oz = (0.72 * dz) / d + 0.22 + 0.28 * fz, l = Math.hypot(ox, oy, oz) || 1;
    out[i * 3] = ox / l; out[i * 3 + 1] = oy / l; out[i * 3 + 2] = oz / l;
    const skin = Math.min(1, d), under = Math.max(0, Math.min(1, 0.5 + 0.5 * dz));
    ao[i] = 0.4 + 0.6 * Math.min(1, skin * skin * (0.75 + 0.25 * under) + 0.1);
  }
  leaves.normal = out;
  leaves.ao = ao;
}

/** A variant's two geometries as arrays, z up, foot at 0, top at 1. Pure: the same options give the same arrays. */
export function growArrays(options: GeneratorOptions): GrownArrays {
  const t = generateTree(options);
  const bark = t.branches, leaves = t.leaves;
  bark.computeBoundingBox(); leaves.computeBoundingBox();
  const top = Math.max(bark.boundingBox!.max.y, leaves.boundingBox!.max.y);
  if (!(top > 0)) throw new Error('maplibre-trees: the tree grew no height');
  const k = 1 / top;
  for (const g of [bark, leaves]) g.rotateX(Math.PI / 2).scale(k, k, k);
  const la = arraysOf(leaves);
  crownNormals(la);
  return { bark: arraysOf(bark), leaves: la };
}

/** The arrays as a geometry again (bounds computed; the leaves' occlusion as `aAo`). */
export function toGeometry(a: GeoArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  if (a.normal) g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  if (a.uv) g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  if (a.index) g.setIndex(new THREE.BufferAttribute(a.index, 1));
  if (a.ao) g.setAttribute('aAo', new THREE.BufferAttribute(a.ao, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** The buffers to transfer (not copy) with a message. */
export const transferables = (a: GrownArrays): ArrayBuffer[] =>
  [a.bark, a.leaves].flatMap((g) => [g.position, g.normal, g.uv, g.index, g.ao].filter((x): x is NonNullable<typeof x> => !!x).map((x) => x.buffer as ArrayBuffer));

/** A variant's half-width (the larger of x and y) at a height of 1. */
export function halfWidthOf(a: GrownArrays): number {
  let m = 0.05;
  for (const g of [a.bark, a.leaves]) for (let i = 0; i < g.position.length; i += 3) m = Math.max(m, Math.abs(g.position[i]), Math.abs(g.position[i + 1]));
  return m;
}
