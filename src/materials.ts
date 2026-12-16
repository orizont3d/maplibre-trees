// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The trees' materials: Lambert with the wind, the season and the crown's shading added in the shaders. Everything that
// moves or changes is a uniform (the clock, the wind, the season, the sun), so nothing is rewritten on the CPU per frame.
// - Wind: each tree sways by the square of its height share, with a phase from its place; the leaves also flutter.
// - Season: each leaf card (4 vertices, so gl_VertexID / 4) has a hash of its own and of its tree's place; the cards
//   above `uLeaf` are cut (bare branches), a share turns to blossom, the rest mixes toward the fresh spring green and
//   then toward the tree's own autumn color (`aAutumn`), each card at its own moment; snow lies on up-facing bark.
// - Crown: the leaves' occlusion (`aAo`, grow.ts crownNormals) and the light through the leaves when the eye looks
//   toward the sun.
import * as THREE from 'three';
import { FRESH_LEAF } from './species.js';
import type { TreeSeasonState } from './season.js';

export interface TreeUniforms {
  uTime: { value: number };
  uWind: { value: number };
  /** The sun's direction in the layer's frame (x east, y north, z up), its color times its strength, the eye. */
  uSun: { value: THREE.Vector3 };
  uSunCol: { value: THREE.Color };
  uEye: { value: THREE.Vector3 };
  uTransl: { value: number };
  uLeaf: { value: number };
  uBloom: { value: number };
  uFresh: { value: number };
  uAutumn: { value: number };
  uSnow: { value: number };
  /** The autumn color of a baked (not instanced) tree. */
  uAutumnCol: { value: THREE.Color };
}

export function treeUniforms(): TreeUniforms {
  return {
    uTime: { value: 0 }, uWind: { value: 0 }, uSun: { value: new THREE.Vector3(-0.4, -0.5, 1).normalize() }, uSunCol: { value: new THREE.Color(0, 0, 0) },
    uEye: { value: new THREE.Vector3(0, 0, 1e4) }, uTransl: { value: 0 }, uLeaf: { value: 1 }, uBloom: { value: 0 }, uFresh: { value: 0 }, uAutumn: { value: 0 },
    uSnow: { value: 0 }, uAutumnCol: { value: new THREE.Color(1, 1, 1) },
  };
}

export function writeSeason(u: TreeUniforms, s: TreeSeasonState) {
  u.uLeaf.value = s.leaf; u.uBloom.value = s.bloom; u.uFresh.value = s.fresh; u.uAutumn.value = s.autumn; u.uSnow.value = s.snow;
}

/** The season's palette (sRGB): blossom white and pink, the snow. */
const SEASON_COLORS = { blossomWhite: '#fbf6f2', blossomPink: '#f2bfd0', snow: '#f4f7fb' } as const;

const lin = (hex: string) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

const VERT_HEAD = /* glsl */ `
uniform float uTime;
uniform float uWind;
uniform vec3 uAutumnCol;
varying float vAo;
varying vec3 vW;
varying vec3 vObj;
varying float vLeafH;
varying float vUp;
varying vec3 vAut;
`;

const vertBody = (leaves: boolean) => /* glsl */ `
      vec2 ip = vec2(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xy;
      #endif
      float ph = dot(ip, vec2(0.13, 0.09));
      vLeafH = fract(sin(floor(float(gl_VertexID) / 4.0) * 12.9898 + fract(ph * 0.37) * 78.233) * 43758.5453);
      #ifdef USE_INSTANCING
        vUp = normalize(mat3(instanceMatrix) * objectNormal).z;
        ${leaves ? 'vAut = aAutumn;' : 'vAut = vec3(1.0);'}
      #else
        vUp = objectNormal.z;
        vAut = uAutumnCol;
      #endif
      float sway = uWind * 0.05 * position.z * position.z;
      transformed.x += sway * sin(uTime * 1.3 + ph);
      transformed.y += sway * 0.6 * cos(uTime * 1.05 + ph * 1.3);
      ${leaves ? 'transformed.xy += uWind * 0.006 * vec2(sin(uTime * 4.1 + position.z * 37.0 + ph), cos(uTime * 3.7 + position.x * 41.0));' : ''}
      vAo = ${leaves ? 'aAo' : '0.72 + 0.28 * clamp(position.z * 4.0, 0.0, 1.0)'};
      vObj = position;
      vec4 wq = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vW = (modelMatrix * wq).xyz;`;

const FRAG_HEAD = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uEye;
uniform float uTransl;
uniform float uLeaf;
uniform float uBloom;
uniform float uFresh;
uniform float uAutumn;
uniform float uSnow;
varying float vAo;
varying vec3 vW;
varying vec3 vObj;
varying float vLeafH;
varying float vUp;
varying vec3 vAut;
float snowCover(float up, float depthCm) {
  float upFace = clamp((up - 0.35) / 0.55, 0.0, 1.0);
  return upFace * clamp(depthCm / 5.0, 0.0, 1.0) * step(0.0001, depthCm);
}
`;

const LEAF_COLOR = /* glsl */ `
      if (vLeafH >= uLeaf) discard;
      {
        float h2 = fract(vLeafH * 7.31), h3 = fract(vLeafH * 13.71), h4 = fract(vLeafH * 3.17);
        float shade = 0.86 + 0.24 * h4;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${lin(FRESH_LEAF)} * shade, 0.75 * uFresh);
        diffuseColor.rgb = mix(diffuseColor.rgb, vAut * (0.85 + 0.3 * h3), clamp(uAutumn * 1.6 - h2 * 0.6, 0.0, 1.0));
        float bl = clamp((uBloom * 0.7 - h4) * 12.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(${lin(SEASON_COLORS.blossomWhite)}, ${lin(SEASON_COLORS.blossomPink)}, h3), bl);
      }
      diffuseColor.rgb *= vAo;`;

// Fine vertical streaks on the bark, and the dark marks of a light (birch) bark, from a hash of the bark's own place
const BARK_COLOR = /* glsl */ `
      float ang = atan(vObj.y, vObj.x);
      float st = fract(sin(dot(floor(vec2(ang * 7.0, vObj.z * 90.0)), vec2(12.9898, 78.233))) * 43758.5453);
      float mk = step(0.84, fract(sin(dot(floor(vec2(ang * 3.0, vObj.z * 240.0)), vec2(39.31, 11.77))) * 43758.5453));
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb *= vAo * mix(0.8 + 0.2 * st, 1.0 - 0.8 * mk, step(0.4, lum));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${lin(SEASON_COLORS.snow)}, 0.92 * snowCover(vUp, uSnow));`;

const LEAF_LIGHT = /* glsl */ `
      vec3 Vd = normalize(vW - uEye);
      float tr = pow(max(dot(Vd, uSun), 0.0), 3.0) * uTransl * (0.35 + 0.65 * vAo);
      reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * tr;`;

/** A tree material (bark or leaves) reading `uniforms`. The leaves need their geometry's `aAo` and, instanced, an
 *  `aAutumn` instance attribute (each tree's autumn color, linear). */
export function treeMaterial(kind: 'bark' | 'leaves', uniforms: TreeUniforms, leafMap: THREE.Texture | null = null): THREE.MeshLambertMaterial {
  const leaves = kind === 'leaves';
  const mat = leaves
    ? new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide, alphaTest: 0.5, map: leafMap })
    : new THREE.MeshLambertMaterial({ color: '#ffffff' });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + (leaves ? 'attribute float aAo;\n#ifdef USE_INSTANCING\nattribute vec3 aAutumn;\n#endif\n' : '')
      + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertBody(leaves)}`);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${leaves ? LEAF_COLOR : BARK_COLOR}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${leaves ? LEAF_LIGHT : ''}`);
  };
  mat.customProgramCacheKey = () => `orizont-trees-${kind}-1`;
  return mat;
}

/** A leaf card's picture: a few leaves in a fixed pattern, white on clear (the material tints it). Drawn in code (no
 *  image file). Null outside a browser. */
export function leafTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const s = 128, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  const leaves: [number, number, number, number][] = [[0.5, 0.3, 0.0, 0.2], [0.3, 0.5, -0.7, 0.17], [0.7, 0.52, 0.7, 0.17], [0.42, 0.72, -0.3, 0.15], [0.62, 0.75, 0.4, 0.14], [0.5, 0.52, 0.1, 0.16]];
  for (const [x, y, a, r] of leaves) {
    g.save(); g.translate(x * s, y * s); g.rotate(a); g.beginPath(); g.ellipse(0, 0, r * s * 0.45, r * s, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
