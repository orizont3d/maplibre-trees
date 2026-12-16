// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The trees' level of detail by their size on screen, and their culling, one tree at a time. A tree is a sphere
// around its middle (its radius from its height and crown); projected with the layer's own matrix (local meters to
// clip), its diameter in CSS pixels picks its level: FULL (the procedural mesh), CARD (crossed quads of its baked
// picture, 6 triangles) or NONE (smaller than `cardPx`, wholly outside the frame, or behind the eye). A level changes
// only past a margin around each threshold (hysteresis), so a tree on the edge does not flicker while the camera
// drifts. The size on screen falls with the distance, so near trees are full and far ones cards. Pure: the same
// matrix and the same trees give the same levels.
export const
  /** Level: the full procedural mesh. */
  FULL = 0,
  /** Level: crossed quads of the tree's baked picture. */
  CARD = 1,
  /** Level: not drawn. */
  NONE = 2;
/** A tree's level of detail: `FULL`, `CARD` or `NONE`. */
export type Level = typeof FULL | typeof CARD | typeof NONE;

/** When a tree is drawn full, as a card, or not at all (`TREE_LOD` holds the defaults). */
export interface TreeLodOptions {
  /** Off: every tree full. `treeLevels` still culls the trees out of the frame; the layer draws every tree whose ground
   *  is known. */
  enabled: boolean;
  /** At or above this many CSS pixels across, the full tree. */
  fullPx: number;
  /** Under this, nothing (a tree of 2-3 pixels reads as the ground's color anyway). */
  cardPx: number;
  /** The margin around each threshold, a share of it. */
  hysteresis: number;
  /** The sphere's radius as a share of the tree's height (when the crown is narrower than that). */
  radius: number;
}
/** The default level of detail: full from 56 CSS pixels across, cards from 2.5, a margin of 0.15 around each threshold,
 *  the sphere's radius 0.55 of the tree's height. */
export const TREE_LOD: Readonly<TreeLodOptions> = Object.freeze({ enabled: true, fullPx: 56, cardPx: 2.5, hysteresis: 0.15, radius: 0.55 });

/** Where the trees stand in the layer's local meters: x, y, ground z, height, crown radius; five numbers a tree. A tree
 *  whose ground is not known yet has a NaN ground (it is not drawn). */
export type TreeBoxes = Float64Array;
export const BOX = 5;

const clip = new Float64Array(4);
/** m (column-major 4x4) times (x, y, z, 1) into `clip`. */
function project(m: ArrayLike<number>, x: number, y: number, z: number) {
  clip[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  clip[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  clip[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  clip[3] = m[3] * x + m[7] * y + m[11] * z + m[15];
}

/** One tree's diameter on screen in CSS pixels (the largest of its three axes' projected spans), and whether its
 *  sphere touches the frame. -1 when its whole sphere is behind the eye; Infinity when its middle is behind the eye
 *  but part of its sphere is in front. */
export function screenSpan(m: ArrayLike<number>, x: number, y: number, z: number, r: number, viewW: number, viewH: number): { px: number; inView: boolean } {
  project(m, x, y, z);
  const w = clip[3];
  if (!(w > 1e-9)) {
    // The middle behind the eye: a tree the camera stands in still shows if any end of its sphere is in front; then
    // it is drawn full (the safe side). Wholly behind: -1.
    for (const [dx, dy, dz] of AXES) for (const sg of [1, -1]) { project(m, x + sg * dx * r, y + sg * dy * r, z + sg * dz * r); if (clip[3] > 1e-9) return { px: Infinity, inView: true }; }
    return { px: -1, inView: false };
  }
  const cx = clip[0] / w, cy = clip[1] / w;
  let span = 0;
  for (const [dx, dy, dz] of AXES) {
    project(m, x + dx * r, y + dy * r, z + dz * r);
    if (!(clip[3] > 1e-9)) continue;
    const sx = ((clip[0] / clip[3] - cx) * viewW) / 2, sy = ((clip[1] / clip[3] - cy) * viewH) / 2;
    span = Math.max(span, Math.hypot(sx, sy));
  }
  // span is the radius in pixels; the frame [-1, 1] grown by it (in NDC) is where the sphere still shows.
  const mx = (2 * span) / viewW, my = (2 * span) / viewH;
  const inView = Math.abs(cx) <= 1 + mx && Math.abs(cy) <= 1 + my;
  return { px: 2 * span, inView };
}
const AXES: [number, number, number][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** The level for `px` pixels, given the tree's level in the last frame (or none yet). */
export function levelFor(px: number, prev: Level | undefined, look: TreeLodOptions): Level {
  const h = look.hysteresis;
  const upFull = look.fullPx * (1 + h), downFull = look.fullPx * (1 - h), upCard = look.cardPx * (1 + h), downCard = look.cardPx * (1 - h);
  if (prev === FULL) return px >= downFull ? FULL : px >= downCard ? CARD : NONE;
  if (prev === CARD) return px >= upFull ? FULL : px >= downCard ? CARD : NONE;
  if (prev === NONE) return px >= upFull ? FULL : px >= upCard ? CARD : NONE;
  return px >= look.fullPx ? FULL : px >= look.cardPx ? CARD : NONE;
}

/** Every tree's level for this frame, into `out` (which holds the last frame's levels on entry, 255 = none yet). */
export function treeLevels(m: ArrayLike<number>, boxes: TreeBoxes, viewW: number, viewH: number, look: TreeLodOptions, out: Uint8Array): Uint8Array {
  const n = Math.floor(boxes.length / BOX);
  for (let i = 0; i < n; i++) {
    const g = boxes[i * BOX + 2], h = boxes[i * BOX + 3], r = Math.max(h * look.radius, boxes[i * BOX + 4]);
    if (!Number.isFinite(g)) { out[i] = NONE; continue; }
    const s = screenSpan(m, boxes[i * BOX], boxes[i * BOX + 1], g + h * 0.5, r, viewW, viewH);
    if (s.px < 0 || !s.inView) { out[i] = NONE; continue; }
    if (!look.enabled) { out[i] = FULL; continue; }
    const prev = out[i] === 255 ? undefined : (out[i] as Level);
    out[i] = levelFor(s.px, prev, look);
  }
  return out;
}

/** How many trees at each level. */
export function tally(levels: Uint8Array, n = levels.length) {
  const t = { full: 0, card: 0, none: 0 };
  for (let i = 0; i < n; i++) { if (levels[i] === FULL) t.full++; else if (levels[i] === CARD) t.card++; else t.none++; }
  return t;
}

/** True when two matrices differ (the levels are worked out again only then). */
export function matrixMoved(a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-12): boolean {
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > eps * Math.max(1, Math.abs(b[i]))) return true;
  return false;
}
