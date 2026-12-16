// SPDX-FileCopyrightText: 2024 Daniel Greenheck
// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The tree generator of ez-tree 1.1.0 by Daniel Greenheck (MIT; its license text is in LICENSE in this folder and in
// THIRD_PARTY.md), ported to TypeScript.
// Changes from the original: geometry only (no materials, no textures, no wind shader, no trellis, no Three.js group);
// the options as plain typed data. The branching, the random sequence and the vertex order are the original's, so a
// preset and a seed give the same geometry as the original generator (checked against it when the port was made).
import * as THREE from 'three';

/** The generator's options (the parts that shape the geometry). Level keys are 0..3. */
export interface GeneratorOptions {
  seed: number;
  type: 'deciduous' | 'evergreen';
  branch: {
    levels: number;
    angle: Record<number, number>;
    children: Record<number, number>;
    force: { direction: { x: number; y: number; z: number }; strength: number };
    gnarliness: Record<number, number>;
    length: Record<number, number>;
    radius: Record<number, number>;
    sections: Record<number, number>;
    segments: Record<number, number>;
    start: Record<number, number>;
    taper: Record<number, number>;
    twist: Record<number, number>;
  };
  leaves: {
    billboard: 'single' | 'double';
    angle: number;
    count: number;
    start: number;
    size: number;
    sizeVariance: number;
  };
}

/** The original's defaults. */
export function defaultOptions(): GeneratorOptions {
  return {
    seed: 0,
    type: 'deciduous',
    branch: {
      levels: 3,
      angle: { 1: 70, 2: 60, 3: 60 },
      children: { 0: 7, 1: 7, 2: 5 },
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.01 },
      gnarliness: { 0: 0.15, 1: 0.2, 2: 0.3, 3: 0.02 },
      length: { 0: 20, 1: 20, 2: 10, 3: 1 },
      radius: { 0: 1.5, 1: 0.7, 2: 0.7, 3: 0.7 },
      sections: { 0: 12, 1: 10, 2: 8, 3: 6 },
      segments: { 0: 8, 1: 6, 2: 4, 3: 3 },
      start: { 1: 0.4, 2: 0.3, 3: 0.3 },
      taper: { 0: 0.7, 1: 0.7, 2: 0.7, 3: 0.7 },
      twist: { 0: 0, 1: 0, 2: 0, 3: 0 },
    },
    leaves: { billboard: 'double', angle: 10, count: 1, start: 0, size: 2.5, sizeVariance: 0.7 },
  };
}

/** The original's `TreeOptions.copy`: every key of `source` that `target` also has, deeply. */
export function copyInto(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const key of Object.keys(source)) {
    if (!Object.prototype.hasOwnProperty.call(target, key)) continue;
    const v = source[key];
    if (typeof v === 'object' && v !== null) copyInto(target[key] as Record<string, unknown>, v as Record<string, unknown>);
    else target[key] = v;
  }
}

/** The options of a preset (a plain object as the original's JSON presets) over the defaults. */
export function optionsFrom(preset: Record<string, unknown>): GeneratorOptions {
  const o = defaultOptions();
  copyInto(o as unknown as Record<string, unknown>, preset);
  return o;
}

/** The original's random sequence (a multiply-with-carry generator). */
export class RNG {
  private w: number;
  private z: number;
  private readonly mask = 0xffffffff;
  constructor(seed: number) {
    this.w = (123456789 + seed) & this.mask;
    this.z = (987654321 - seed) & this.mask;
  }
  /** A number between min and max. */
  random(max = 1, min = 0): number {
    this.z = (36969 * (this.z & 65535) + (this.z >> 16)) & this.mask;
    this.w = (18000 * (this.w & 65535) + (this.w >> 16)) & this.mask;
    let result = ((this.z << 16) + (this.w & 65535)) >>> 0;
    result /= 4294967296;
    return (max - min) * result + min;
  }
}

interface Branch { origin: THREE.Vector3; orientation: THREE.Euler; length: number; radius: number; level: number; sectionCount: number; segmentCount: number }
interface Section { origin: THREE.Vector3; orientation: THREE.Euler; radius: number }

const branchOf = (origin: THREE.Vector3, orientation: THREE.Euler, length: number, radius: number, level: number, sectionCount: number, segmentCount: number): Branch =>
  ({ origin: origin.clone(), orientation: orientation.clone(), length, radius, level, sectionCount, segmentCount });

/** A tree's two geometries, Y up as the original grows them (its foot at the origin). */
export interface GeneratedTree { branches: THREE.BufferGeometry; leaves: THREE.BufferGeometry }

/** Grows one tree. Pure: the same options give the same geometry. */
export function generateTree(o: GeneratorOptions): GeneratedTree {
  const branches = { verts: [] as number[], normals: [] as number[], indices: [] as number[], uvs: [] as number[] };
  const leaves = { verts: [] as number[], indices: [] as number[], uvs: [] as number[] };
  const rng = new RNG(o.seed);
  const queue: Branch[] = [branchOf(new THREE.Vector3(), new THREE.Euler(), o.branch.length[0], o.branch.radius[0], 0, o.branch.sections[0], o.branch.segments[0])];

  const generateLeaf = (origin: THREE.Vector3, orientation: THREE.Euler) => {
    let i = leaves.verts.length / 3;
    const leafSize = o.leaves.size * (1 + rng.random(o.leaves.sizeVariance, -o.leaves.sizeVariance));
    const W = leafSize, L = leafSize;
    const createLeaf = (rotation: number) => {
      const v = [new THREE.Vector3(-W / 2, L, 0), new THREE.Vector3(-W / 2, 0, 0), new THREE.Vector3(W / 2, 0, 0), new THREE.Vector3(W / 2, L, 0)]
        .map((p) => p.applyEuler(new THREE.Euler(0, rotation, 0)).applyEuler(orientation).add(origin));
      for (const p of v) leaves.verts.push(p.x, p.y, p.z);
      leaves.uvs.push(0, 1, 0, 0, 1, 0, 1, 1);
      leaves.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
      i += 4;
    };
    createLeaf(0);
    if (o.leaves.billboard === 'double') createLeaf(Math.PI / 2);
  };

  const along = (sections: Section[], start: number) => {
    const sectionIndex = Math.floor(start * (sections.length - 1));
    const a = sections[sectionIndex];
    const b = sectionIndex === sections.length - 1 ? a : sections[sectionIndex + 1];
    const alpha = (start - sectionIndex / (sections.length - 1)) / (1 / (sections.length - 1));
    const origin = new THREE.Vector3().lerpVectors(a.origin, b.origin, alpha);
    const qA = new THREE.Quaternion().setFromEuler(a.orientation);
    const qB = new THREE.Quaternion().setFromEuler(b.orientation);
    const parent = new THREE.Euler().setFromQuaternion(qB.slerp(qA, alpha));
    return { a, b, alpha, origin, parent };
  };

  const turned = (parent: THREE.Euler, angleDeg: number, radialAngle: number) => {
    const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angleDeg / (180 / Math.PI));
    const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), radialAngle);
    const q3 = new THREE.Quaternion().setFromEuler(parent);
    return new THREE.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
  };

  const generateChildBranches = (count: number, level: number, sections: Section[]) => {
    const radialOffset = rng.random();
    for (let i = 0; i < count; i++) {
      const childStart = rng.random(1.0, o.branch.start[level]);
      const { a, b, alpha, origin, parent } = along(sections, childStart);
      const radius = o.branch.radius[level] * ((1 - alpha) * a.radius + alpha * b.radius);
      const orientation = turned(parent, o.branch.angle[level], 2.0 * Math.PI * (radialOffset + i / count));
      const length = o.branch.length[level] * (o.type === 'evergreen' ? 1.0 - childStart : 1.0);
      queue.push(branchOf(origin, orientation, length, radius, level, o.branch.sections[level], o.branch.segments[level]));
    }
  };

  const generateLeaves = (sections: Section[]) => {
    const radialOffset = rng.random();
    for (let i = 0; i < o.leaves.count; i++) {
      const leafStart = rng.random(1.0, o.leaves.start);
      const { origin, parent } = along(sections, leafStart);
      generateLeaf(origin, turned(parent, o.leaves.angle, 2.0 * Math.PI * (radialOffset + i / o.leaves.count)));
    }
  };

  const generateBranch = (branch: Branch) => {
    const indexOffset = branches.verts.length / 3;
    const sectionOrientation = branch.orientation.clone();
    const sectionOrigin = branch.origin.clone();
    // The original compares with 'Deciduous' (capital D, never equal), so the divisor is always 1: kept as is.
    const sectionLength = branch.length / branch.sectionCount;
    const sections: Section[] = [];

    for (let i = 0; i <= branch.sectionCount; i++) {
      let sectionRadius = branch.radius;
      if (i === branch.sectionCount && branch.level === o.branch.levels) sectionRadius = 0.001;
      else if (o.type === 'deciduous') sectionRadius *= 1 - o.branch.taper[branch.level] * (i / branch.sectionCount);
      else sectionRadius *= 1 - i / branch.sectionCount;

      let first: { vertex: THREE.Vector3; normal: THREE.Vector3; uvY: number } | undefined;
      for (let j = 0; j < branch.segmentCount; j++) {
        const angle = (2.0 * Math.PI * j) / branch.segmentCount;
        const vertex = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(sectionRadius).applyEuler(sectionOrientation).add(sectionOrigin);
        const normal = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).applyEuler(sectionOrientation).normalize();
        const uvY = i % 2 === 0 ? 0 : 1;
        branches.verts.push(vertex.x, vertex.y, vertex.z);
        branches.normals.push(normal.x, normal.y, normal.z);
        branches.uvs.push(j / branch.segmentCount, uvY);
        if (j === 0) first = { vertex, normal, uvY };
      }
      // The first vertex again, so the uv wraps
      branches.verts.push(first!.vertex.x, first!.vertex.y, first!.vertex.z);
      branches.normals.push(first!.normal.x, first!.normal.y, first!.normal.z);
      branches.uvs.push(1, first!.uvY);

      sections.push({ origin: sectionOrigin.clone(), orientation: sectionOrientation.clone(), radius: sectionRadius });
      sectionOrigin.add(new THREE.Vector3(0, sectionLength, 0).applyEuler(sectionOrientation));

      const gnarliness = Math.max(1, 1 / Math.sqrt(sectionRadius)) * o.branch.gnarliness[branch.level];
      sectionOrientation.x += rng.random(gnarliness, -gnarliness);
      sectionOrientation.z += rng.random(gnarliness, -gnarliness);

      const qSection = new THREE.Quaternion().setFromEuler(sectionOrientation);
      const qTwist = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.branch.twist[branch.level]);
      const qForce = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().copy(o.branch.force.direction as THREE.Vector3));
      qSection.multiply(qTwist);
      qSection.rotateTowards(qForce, o.branch.force.strength / sectionRadius);
      sectionOrientation.setFromQuaternion(qSection);
    }

    // The side of each section (a cylinder without end caps)
    const N = branch.segmentCount + 1;
    for (let i = 0; i < branch.sectionCount; i++) {
      for (let j = 0; j < branch.segmentCount; j++) {
        const v1 = indexOffset + i * N + j, v2 = indexOffset + i * N + (j + 1), v3 = v1 + N, v4 = v2 + N;
        branches.indices.push(v1, v3, v2, v2, v3, v4);
      }
    }

    // A deciduous tree's terminal branch grows out of the end of its parent
    if (o.type === 'deciduous') {
      const last = sections[sections.length - 1];
      if (branch.level < o.branch.levels) {
        queue.push(branchOf(last.origin, last.orientation, o.branch.length[branch.level + 1], last.radius, branch.level + 1, branch.sectionCount, branch.segmentCount));
      } else {
        generateLeaf(last.origin, last.orientation);
      }
    }
    if (branch.level === o.branch.levels) generateLeaves(sections);
    else if (branch.level < o.branch.levels) generateChildBranches(o.branch.children[branch.level], branch.level + 1, sections);
  };

  while (queue.length > 0) generateBranch(queue.shift()!);

  const index = (a: number[], count: number) => (count > 65535 ? new Uint32Array(a) : new Uint16Array(a));
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(branches.verts), 3));
  b.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(branches.normals), 3));
  b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(branches.uvs), 2));
  b.setIndex(new THREE.BufferAttribute(index(branches.indices, branches.verts.length / 3), 1));
  const l = new THREE.BufferGeometry();
  l.setAttribute('position', new THREE.BufferAttribute(new Float32Array(leaves.verts), 3));
  l.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(leaves.uvs), 2));
  l.setIndex(new THREE.BufferAttribute(index(leaves.indices, leaves.verts.length / 3), 1));
  l.computeVertexNormals();
  return { branches: b, leaves: l };
}
