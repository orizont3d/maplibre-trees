// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOX, CARD, FULL, NONE, TREE_LOD, levelFor, matrixMoved, screenSpan, tally, treeLevels } from '../src/lod.js';

/** A camera 2 m above the ground at the origin of the local frame (x east, y north, z up), looking north. */
function streetView(w = 800, h = 600) {
  const cam = new THREE.PerspectiveCamera(50, w / h, 0.5, 20000);
  cam.position.set(0, 0, 2); cam.up.set(0, 0, 1); cam.lookAt(0, 1000, 2); cam.updateMatrixWorld(true);
  return cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements;
}
/** Trees 15 m tall, 6 m crown radius, standing north of the camera at the given distances. */
function boxesAt(ds: number[], ground = 0): Float64Array {
  const b = new Float64Array(ds.length * BOX);
  ds.forEach((d, i) => b.set([0, d, ground, 15, 6], i * BOX));
  return b;
}

describe('level of detail by distance', () => {
  it('near trees full, farther ones cards, the farthest not drawn', () => {
    const vp = streetView(), out = new Uint8Array(3).fill(255);
    treeLevels(vp, boxesAt([30, 600, 15000]), 800, 600, TREE_LOD, out);
    expect(Array.from(out)).toEqual([FULL, CARD, NONE]);
  });

  it('the level falls monotonically with the distance', () => {
    const vp = streetView(), ds = [10, 50, 100, 200, 400, 800, 1600, 3200, 6400, 12800];
    const out = treeLevels(vp, boxesAt(ds), 800, 600, TREE_LOD, new Uint8Array(ds.length).fill(255));
    for (let i = 1; i < ds.length; i++) expect(out[i]).toBeGreaterThanOrEqual(out[i - 1]);
    const px = ds.map((d) => screenSpan(vp, 0, d, 7.5, 9, 800, 600).px);
    for (let i = 1; i < px.length; i++) expect(px[i]).toBeLessThan(px[i - 1]);
  });

  it('behind the eye, out of the frame or without ground: not drawn', () => {
    const vp = streetView(), b = new Float64Array(3 * BOX);
    b.set([0, -200, 0, 15, 6], 0);            // behind
    b.set([3000, 100, 0, 15, 6], BOX);        // far to the side, out of the frame
    b.set([0, 50, NaN, 15, 6], 2 * BOX);      // ground unknown
    expect(Array.from(treeLevels(vp, b, 800, 600, TREE_LOD, new Uint8Array(3).fill(255)))).toEqual([NONE, NONE, NONE]);
  });

  it('switches only past the margin around a threshold (no flicker)', () => {
    const look = TREE_LOD, at = look.fullPx;
    expect(levelFor(at * 0.95, FULL, look)).toBe(FULL);
    expect(levelFor(at * 1.05, CARD, look)).toBe(CARD);
    expect(levelFor(at * 0.8, FULL, look)).toBe(CARD);
    expect(levelFor(at * 1.2, CARD, look)).toBe(FULL);
  });

  it('with the LOD off every tree in the frame is full', () => {
    const out = treeLevels(streetView(), boxesAt([30, 600, 5000]), 800, 600, { ...TREE_LOD, enabled: false }, new Uint8Array(3).fill(255));
    expect(Array.from(out)).toEqual([FULL, FULL, FULL]);
  });

  it('counts the levels and notices a moved matrix', () => {
    expect(tally(new Uint8Array([FULL, CARD, CARD, NONE]))).toEqual({ full: 1, card: 2, none: 1 });
    const a = streetView(), b = [...a]; b[12] += 1e-3;
    expect(matrixMoved(a, a)).toBe(false);
    expect(matrixMoved(b, a)).toBe(true);
  });
});
