// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The far trees as impostors. Each variant is drawn once, by the layer's own renderer, into one atlas: a side view and
// a view from above, side by side in the variant's row, in the layer's light and season. A far tree is then three quads
// (two crossed upright ones with the side view, one level one across the crown with the view from above): 6 triangles
// instead of thousands, and every far tree of a layer in one draw call. Each card is tinted by its tree's shade.
import * as THREE from 'three';
import { treeMaterial, type TreeUniforms } from './materials.js';

/** The atlas: one row per variant, its side view in the left half, its view from above in the right half. */
const CELL_PX = 256;
interface AtlasCell { u: number; v: number; w: number; h: number }
/** Variant `i` of `n`'s rectangle in the atlas's uv. */
export const atlasCell = (i: number, n: number): AtlasCell => ({ u: 0, v: i / n, w: 1, h: 1 / n });
export const atlasSize = (n: number) => ({ width: CELL_PX * 2, height: CELL_PX * n });

/** The card: two upright quads crossed (x from -0.5 to 0.5, z from 0 to 1; uv in the left half) and one level quad at
 *  `crown` of the height (uv in the right half). Scaled per tree by its instance matrix. */
export function cardGeometry(crown = 0.7): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const quad = (p: number[][], t: number[][]) => { const b = pos.length / 3; p.forEach((q) => pos.push(...q)); t.forEach((q) => uv.push(...q)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const side = [[0, 0], [0.5, 0], [0.5, 1], [0, 1]];
  quad([[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]], side);
  quad([[0, -0.5, 0], [0, 0.5, 0], [0, 0.5, 1], [0, -0.5, 1]], side);
  quad([[-0.5, -0.5, crown], [0.5, -0.5, crown], [0.5, 0.5, crown], [-0.5, 0.5, crown]], [[0.5, 0], [1, 0], [1, 1], [0.5, 1]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The card's material: the atlas, cut at its alpha, each instance's rectangle from its `aCell` attribute; the tint
 *  through instanceColor. */
export function cardMaterial(atlas: THREE.Texture | null): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = aCell.xy + uv * aCell.zw;\n#endif');
  };
  m.customProgramCacheKey = () => 'orizont-trees-card-1';
  return m;
}

interface BakeVariant { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry; hw: number; leaf: THREE.Color; barkColor: THREE.Color; autumn: THREE.Color }

/** Draws every variant's two views into `target` (one row each): an orthographic camera from the south for the side,
 *  from above for the top, the variants in the layer's materials (season included, no wind) and lights. The caller
 *  runs it outside MapLibre's draw (prerender) and resets the GL state after. */
export function bakeAtlas(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, variants: BakeVariant[], uniforms: TreeUniforms, leafMap: THREE.Texture | null, lights: THREE.Light[]) {
  const scene = new THREE.Scene();
  for (const l of lights) scene.add(l.clone());
  const still: TreeUniforms = { ...uniforms, uWind: { value: 0 }, uTime: { value: 0 }, uTransl: { value: 0 }, uAutumnCol: { value: new THREE.Color() } };
  const barkMat = treeMaterial('bark', still), leafMat = treeMaterial('leaves', still, leafMap);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, -10, 10);
  // With a render target three takes the scissor switch from the target: without it each cell's clear wipes the atlas
  target.scissorTest = true;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  variants.forEach((v, i) => {
    barkMat.color.copy(v.barkColor); leafMat.color.copy(v.leaf); still.uAutumnCol.value.copy(v.autumn);
    const bark = new THREE.Mesh(v.bark, barkMat), leaves = new THREE.Mesh(v.leaves, leafMat);
    scene.add(bark, leaves);
    for (const view of ['side', 'top'] as const) {
      const x = view === 'side' ? 0 : CELL_PX, y = i * CELL_PX;
      target.viewport.set(x, y, CELL_PX, CELL_PX); target.scissor.set(x, y, CELL_PX, CELL_PX);
      renderer.setRenderTarget(target);
      renderer.clear(true, true, false);
      if (view === 'side') { cam.left = -v.hw; cam.right = v.hw; cam.top = 1; cam.bottom = 0; cam.position.set(0, -5, 0); cam.up.set(0, 0, 1); }
      else { cam.left = -v.hw; cam.right = v.hw; cam.top = v.hw; cam.bottom = -v.hw; cam.position.set(0, 0, 5); cam.up.set(0, 1, 0); }
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      renderer.render(scene, cam);
    }
    scene.remove(bark, leaves);
  });
  target.scissorTest = false;
  target.viewport.set(0, 0, target.width, target.height); target.scissor.set(0, 0, target.width, target.height);
  renderer.setRenderTarget(null);
  barkMat.dispose(); leafMat.dispose();
}
