// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Procedural 3D trees from GeoJSON points as one MapLibre custom layer in the map's own WebGL context.
// - A few variants per species are grown from seeds (grow.ts, in a worker when there is one), then each variant is
//   drawn as two instanced meshes (bark, leaves): two draws per variant whatever the number of trees.
// - Level of detail (lod.ts): near trees full, far ones as cards of their baked picture (cards.ts, one draw for all),
//   the smallest and those out of the frame not drawn. The instance buffers are written only when a tree changes
//   level, never per frame: the wind, the season and the light are uniforms read by the shaders (materials.ts).
// - Every tree stands on the terrain: not drawn while its ground is unknown (null), seated when the DEM tile arrives
//   and again when the terrain changes (the ground reads of @orizont3d/maplibre-three-models).
// - The wind runs on an injectable clock; with reduced motion the trees stand still.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import {
  drawLayer, globeFrame, localFrame, mapRenderer, performanceClock, readGrounds, releaseMapRenderer, setLayerCamera,
  systemReducedMotion, TerrainRevision, type Clock, type Grounded, type GroundMap,
} from '@orizont3d/maplibre-three-models';
import { growArrays, halfWidthOf, toGeometry, variantOptions, type Detail, type GrownArrays } from './grow.js';
import { growInWorker, type WorkerOption } from './grow-async.js';
import { BOX, CARD, FULL, NONE, TREE_LOD, matrixMoved, tally, treeLevels, type TreeLodOptions } from './lod.js';
import { atlasCell, atlasSize, bakeAtlas, cardGeometry, cardMaterial } from './cards.js';
import { leafTexture, treeMaterial, treeUniforms, writeSeason, type TreeUniforms } from './materials.js';
import { readTrees, type ReadOptions, type TreePointCollection, type TreePointFeature, type TreeRecord } from './points.js';
import { barkColor, hexToRgb, leafColor, SPECIES, type TreeSpecies } from './species.js';
import { checkSeason, hemisphereOf, SEASON_NEUTRAL, seasonAt, type Hemisphere, type TreeSeasonState } from './season.js';
import { hash01 } from './hash.js';
import type { GeneratorOptions } from './vendor/ez-tree/generator.js';

/** The season: a state set by hand, or a date (the hemisphere from the trees' latitude unless given). */
export type SeasonInput = Partial<TreeSeasonState> | { date: Date | string; hemisphere?: Hemisphere; bloom?: number };

/** Options of the `TreesLayer` constructor. */
export interface TreesLayerOptions {
  /** The layer's id in the map's style. Required: the constructor throws without one. */
  id: string;
  /** The trees: a GeoJSON FeatureCollection of Points (or a list of features). */
  data?: TreePointCollection | TreePointFeature[];
  /** Which properties hold the species, the height (m), the crown diameter (m) and the seed. */
  properties?: ReadOptions['properties'];
  /** The species catalog (default: the package's SPECIES). Records match it by id, name, scientific name or genus. */
  species?: Record<string, TreeSpecies>;
  /** A tree without a height: 'species' (default) draws the species' typical size, 'skip' leaves it out. */
  missingHeight?: 'species' | 'skip';
  /** The layer's seed: the variants' shapes and every tree's turn and shade follow from it. Default 1. */
  seed?: number;
  /** Shapes grown per species (each tree takes one by its seed). Default 3. */
  variantsPerSpecies?: number;
  /** 'lite' (default): lighter trees for thousands; 'full': as the presets were made. */
  detail?: Detail;
  /** The level of detail (cards for far trees); false = every tree full. */
  lod?: Partial<TreeLodOptions> | false;
  /** The season the trees are drawn in (a state, or a date). Default: summer's full trees (`SEASON_NEUTRAL`). */
  season?: SeasonInput;
  /** The wind's sway, 0 = still. Default 0.6. */
  wind?: number;
  /** The clock of the wind (seconds); a video export gives its own. Default: the browser's. */
  clock?: Clock;
  /** 'auto' (default) follows prefers-reduced-motion; true stills the wind. */
  reducedMotion?: boolean | 'auto';
  /** Below this zoom the trees are not drawn. Default: no lower limit. */
  minZoom?: number;
  /** At or above this zoom the trees are not drawn. Default: no upper limit. */
  maxZoom?: number;
  /** Draw on the globe projection too. Default true. */
  globe?: boolean;
  /** Where the variants grow: 'auto' (default) in the package's worker when the browser can, 'off' on the main thread,
   *  or a function that starts the worker (for bundlers that need it spelled out). */
  worker?: WorkerOption;
}

/** Fired when the trees of the last `setData` (or of the `data` option) are grown and placed. */
export interface TreesReadyEvent {
  /** Always 'ready'. */
  type: 'ready';
  /** How many features were read as trees. */
  trees: number;
  /** The features left out: their index in the input and why. */
  skipped: { index: number; reason: string }[]
}
/** Fired when growing the trees fails (the promise of `setData` rejects with the same error). */
export interface TreesErrorEvent {
  /** Always 'error'. */
  type: 'error';
  /** What failed. */
  error: Error
}
/** The layer's events by name, for `on` and `off`. */
export interface TreesEventMap {
  /** The trees are grown and placed. */
  ready: TreesReadyEvent;
  /** Growing the trees failed. */
  error: TreesErrorEvent
}

/** What the layer drew in its last frame. */
export interface TreesStats {
  /** Trees in the layer, drawn or not. */
  trees: number;
  /** Grown variants (species shapes), each drawn as two instanced meshes. */
  variants: number;
  /** Trees drawn as full meshes. */
  full: number;
  /** Trees drawn as cards of their baked picture. */
  card: number;
  /** Trees not drawn (too small on screen, out of the frame, or with no known ground). */
  none: number;
  /** Trees whose ground height is not known yet (not drawn until it is). */
  waitingForGround: number;
  /** Draw calls: one per instanced mesh with trees in it, plus one for the cards. */
  draws: number;
  /** Triangles drawn, over every instance. */
  triangles: number
}

interface Slot {
  species: TreeSpecies;
  k: number;
  options: GeneratorOptions;
  members: number[];
  hw: number;
  bark?: THREE.InstancedMesh;
  leaves?: THREE.InstancedMesh;
  autumn?: THREE.InstancedBufferAttribute;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
const _c = new THREE.Color(), _inv = new THREE.Matrix4(), _v4 = new THREE.Vector4();
const FIXED_SUN = new THREE.Vector3(-0.4, -0.5, 1).normalize();

const linear = (rgb: [number, number, number], out: Float32Array, at: number) => { _c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace); out[at] = _c.r; out[at + 1] = _c.g; out[at + 2] = _c.b; };

/** Procedural 3D trees from GeoJSON points: a MapLibre custom layer drawn with Three.js in the map's own WebGL context.
 *  Throws when the options have no id or `variantsPerSpecies` is under 1, and when `wind` is negative or not finite. */
export class TreesLayer implements CustomLayerInterface {
  /** The MapLibre `CustomLayerInterface` id: the `id` of the options. */
  readonly id: string;
  /** The MapLibre `CustomLayerInterface` type: always 'custom'. */
  readonly type = 'custom' as const;
  /** The MapLibre `CustomLayerInterface` rendering mode: '3d', the trees share the map's depth buffer. */
  readonly renderingMode = '3d' as const;
  /** The Three.js scene the trees are in. */
  readonly scene = new THREE.Scene();

  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private readonly camera = new THREE.Camera();
  private readonly mercOrigin = new THREE.Matrix4();
  private readonly globeOrigin = new THREE.Matrix4();
  private readonly vp = new THREE.Matrix4();
  private readonly group = new THREE.Group();
  private readonly uniforms: TreeUniforms = treeUniforms();
  private leafMap: THREE.Texture | null = null;
  private readonly barkMat: THREE.MeshLambertMaterial;
  private readonly leafMat: THREE.MeshLambertMaterial;
  private readonly sun = new THREE.DirectionalLight('#ffffff', 1);
  private readonly ambient = new THREE.AmbientLight('#dfe6ff', 0.85);
  private readonly hemi = new THREE.HemisphereLight('#bcd3ee', '#5b5142', 0);

  private readonly opts: TreesLayerOptions;
  private readonly lod: TreeLodOptions;
  private readonly clock: Clock;
  private reduced: boolean;
  private media?: MediaQueryList;
  private wind: number;
  private seasonInput: SeasonInput | undefined;
  private season: TreeSeasonState = { ...SEASON_NEUTRAL };

  private records: TreeRecord[] = [];
  private skipped: { index: number; reason: string }[] = [];
  private slots: Slot[] = [];
  /** Per tree in drawing order (grouped by slot): its record, slot, box, full matrix, level and colors. */
  private order: number[] = [];
  private slotOf = new Int32Array(0);
  private boxes = new Float64Array(0);
  private full = new Float32Array(0);
  private levels = new Uint8Array(0);
  private shown = new Uint8Array(0);
  private leafRGB = new Float32Array(0);
  private barkRGB = new Float32Array(0);
  private autRGB = new Float32Array(0);
  private grounds: Grounded[] = [];
  private unknown = 0;
  private center: [number, number] = [0, 0];
  private cards?: THREE.InstancedMesh;
  private atlas?: THREE.WebGLRenderTarget;
  private baked = false;
  private readonly lastVp = new Float64Array(16).fill(NaN);
  private dirty = true;
  private anyFull = false;
  private built = false;
  private compiled = false;
  private generation = 0;
  private loading: Promise<void> = Promise.resolve();
  private readonly revision = new TerrainRevision();
  private seenRevision = -1;
  private frames = 0;
  private readonly listeners: { [K in keyof TreesEventMap]: Set<(e: TreesEventMap[K]) => void> } = { ready: new Set(), error: new Set() };

  constructor(options: TreesLayerOptions) {
    if (!options || typeof options.id !== 'string' || !options.id) throw new TypeError('maplibre-trees: TreesLayer needs an id');
    this.opts = { seed: 1, variantsPerSpecies: 3, detail: 'lite', wind: 0.6, reducedMotion: 'auto', globe: true, worker: 'auto', missingHeight: 'species', ...options };
    if (!(this.opts.variantsPerSpecies! >= 1)) throw new RangeError('maplibre-trees: variantsPerSpecies must be 1 or more');
    this.id = options.id;
    this.lod = options.lod === false ? { ...TREE_LOD, enabled: false } : { ...TREE_LOD, ...(options.lod ?? {}) };
    this.clock = options.clock ?? performanceClock;
    this.reduced = this.opts.reducedMotion === 'auto' ? systemReducedMotion() : !!this.opts.reducedMotion;
    this.wind = this.checkWind(this.opts.wind!);
    this.barkMat = treeMaterial('bark', this.uniforms);
    this.leafMat = treeMaterial('leaves', this.uniforms, null);
    this.sun.position.copy(FIXED_SUN);
    this.scene.add(this.sun, this.ambient, this.hemi, this.group);
    this.seasonInput = options.season;
    if (options.data) this.loading = this.setData(options.data);
  }

  // ---------------------------------------------------------------- data

  /** Replaces the trees. Resolves once they are grown and placed (the 'ready' event fires then too); rejects, with an
   *  'error' event, when growing them fails. A call that a newer one replaces resolves without building or reporting. */
  setData(data: TreePointCollection | TreePointFeature[]): Promise<void> {
    const gen = ++this.generation;
    const { trees, skipped } = readTrees(data, { properties: this.opts.properties, catalog: this.opts.species, missingHeight: this.opts.missingHeight, seed: this.opts.seed });
    const n = this.opts.variantsPerSpecies!, seed = Math.round(this.opts.seed!);
    // The variants the trees need: each tree takes one of its species' `n` shapes by its seed
    const byKey = new Map<string, Slot>();
    const slotOfRecord = trees.map((t) => {
      const k = Math.floor(hash01(t.seed, 11, 17) * n), key = `${t.species.id}|${k}`;
      let s = byKey.get(key);
      if (!s) { s = { species: t.species, k, options: variantOptions(t.species.shape, seed * 97 + k, this.opts.detail), members: [], hw: 0.3 }; byKey.set(key, s); }
      return s;
    });
    trees.forEach((t, i) => slotOfRecord[i].members.push(i));
    const slots = [...byKey.values()].sort((a, b) => (a.species.id < b.species.id ? -1 : a.species.id > b.species.id ? 1 : a.k - b.k));
    const grow = async (): Promise<GrownArrays[]> => {
      const viaWorker = typeof window !== 'undefined' ? await growInWorker(slots.map((s) => s.options), this.opts.worker) : null;
      return viaWorker ?? slots.map((s) => growArrays(s.options));
    };
    this.loading = grow().then((arrays) => {
      if (gen !== this.generation) return;
      this.build(trees, skipped, slots, arrays);
      this.emit('ready', { type: 'ready', trees: trees.length, skipped });
    }, (err: unknown) => {
      if (gen !== this.generation) return; // replaced by a newer setData: only the current trees report an error
      const error = err instanceof Error ? err : new Error(String(err));
      this.emit('error', { type: 'error', error });
      throw error;
    });
    return this.loading;
  }

  /** Resolves once the current trees are grown and placed. */
  ready(): Promise<void> { return this.loading; }

  /** The trees as drawn (their place, species, height and where it came from), in the input's order. */
  trees(): readonly Readonly<TreeRecord>[] { return this.records; }

  /** The features left out, with why. */
  skippedFeatures(): readonly { index: number; reason: string }[] { return this.skipped; }

  /** How many trees of each species (the text alternative of the 3D view). */
  summary(): { species: string; name: string; count: number; heightsFromData: number }[] {
    const m = new Map<string, { species: string; name: string; count: number; heightsFromData: number }>();
    for (const t of this.records) {
      const e = m.get(t.species.id) ?? { species: t.species.id, name: t.species.name, count: 0, heightsFromData: 0 };
      e.count++; if (t.heightFromData) e.heightsFromData++;
      m.set(t.species.id, e);
    }
    return [...m.values()].sort((a, b) => b.count - a.count || (a.species < b.species ? -1 : 1));
  }

  private build(records: TreeRecord[], skipped: { index: number; reason: string }[], slots: Slot[], arrays: GrownArrays[]) {
    this.disposeMeshes();
    this.records = records; this.skipped = skipped; this.slots = slots;
    const n = records.length;
    this.order = slots.flatMap((s) => s.members);
    this.slotOf = Int32Array.from(slots.flatMap((s, si) => s.members.map(() => si))); this.boxes = new Float64Array(n * BOX); this.full = new Float32Array(n * 16);
    this.levels = new Uint8Array(n).fill(255); this.shown = new Uint8Array(n).fill(255);
    this.leafRGB = new Float32Array(n * 3); this.barkRGB = new Float32Array(n * 3); this.autRGB = new Float32Array(n * 3);
    this.grounds = [];
    this.built = true; this.dirty = true; this.compiled = false;
    if (!n) { this.map?.triggerRepaint(); return; }

    this.center = [records.reduce((s, t) => s + t.lng, 0) / n, records.reduce((s, t) => s + t.lat, 0) / n];
    const toLocal = localFrame(this.center, this.mercOrigin);
    globeFrame(this.center[0], this.center[1], this.globeOrigin);
    if (this.seasonInput) this.applySeason(this.seasonInput);

    slots.forEach((s, si) => {
      const a = arrays[si];
      s.hw = halfWidthOf(a);
      const bark = toGeometry(a.bark), leaves = toGeometry(a.leaves);
      const count = s.members.length;
      s.autumn = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      leaves.setAttribute('aAutumn', s.autumn);
      s.bark = new THREE.InstancedMesh(bark, this.barkMat, count);
      s.leaves = new THREE.InstancedMesh(leaves, this.leafMat, count);
      for (const m of [s.bark, s.leaves]) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
        m.frustumCulled = false; m.count = 0;
        this.group.add(m);
      }
    });
    this.order.forEach((ri, k) => {
      const t = records[ri], s = slots[this.slotOf[k]], [x, y] = toLocal(t.lng, t.lat);
      const crownR = t.crown !== null ? t.crown / 2 : s.hw * t.height;
      this.boxes.set([x, y, NaN, t.height, crownR], k * BOX);
      this.grounds.push({ lng: t.lng, lat: t.lat, ground: null });
      linear(leafColor(t.species, 0, t.timing, t.shade), this.leafRGB, k * 3);
      linear(leafColor(t.species, 1, t.timing, t.shade), this.autRGB, k * 3);
      linear(barkColor(t.species, t.shade), this.barkRGB, k * 3);
    });
    this.unknown = n;
    if (this.lod.enabled) {
      const g = cardGeometry();
      g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
      this.cards = new THREE.InstancedMesh(g, cardMaterial(null), n);
      this.cards.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      this.cards.frustumCulled = false; this.cards.count = 0; this.cards.visible = false;
      this.group.add(this.cards);
    }
    this.seenRevision = -1;
    this.settleGrounds(true);
    this.compile();
    this.map?.triggerRepaint();
  }

  // ---------------------------------------------------------------- look

  /** Sets the season (a state, or a date and hemisphere): uniforms only, nothing is rebuilt. */
  setSeason(season: SeasonInput) {
    this.seasonInput = season;
    this.applySeason(season);
    this.map?.triggerRepaint();
  }

  /** The season the trees are drawn in now. */
  getSeason(): TreeSeasonState { return { ...this.season }; }

  private applySeason(season: SeasonInput) {
    const next = 'date' in season
      ? seasonAt(season.date, season.hemisphere ?? hemisphereOf(this.center[1]), season.bloom)
      : checkSeason(season);
    const moved = (Object.keys(next) as (keyof TreeSeasonState)[]).some((k) => Math.abs(next[k] - this.season[k]) > 0.01);
    this.season = next;
    writeSeason(this.uniforms, next);
    if (moved) this.baked = false;
  }

  /** Sets the wind's sway (0 = still). Throws when it is negative or not finite. */
  setWind(wind: number) { this.wind = this.checkWind(wind); this.map?.triggerRepaint(); }
  /** The wind's sway (0 = still). */
  getWind(): number { return this.wind; }
  private checkWind(w: number) { if (!(w >= 0) || !Number.isFinite(w)) throw new RangeError('maplibre-trees: wind must be a number of 0 or more'); return w; }

  /** Whether the wind is stilled (reduced motion). */
  get reducedMotion(): boolean { return this.reduced; }

  /** Stills (true) or lets move (false) the trees, overriding the visitor's setting; kept when the layer is removed
   *  and added again. */
  setReducedMotion(on: boolean) {
    this.opts.reducedMotion = on;
    this.media?.removeEventListener?.('change', this.onMedia);
    this.media = undefined;
    this.reduced = on;
    this.map?.triggerRepaint();
  }

  /** The sun (degrees: azimuth clockwise from north, altitude above the horizon) as the trees' light, with the light
   *  through the leaves against it; null back to the fixed light from the south-west. Throws when the azimuth or the
   *  altitude is not finite. */
  setSun(sun: { azimuth: number; altitude: number } | null) {
    if (sun === null) {
      this.sun.position.copy(FIXED_SUN); this.sun.color.set('#ffffff'); this.sun.intensity = 1;
      this.ambient.intensity = 0.85; this.hemi.intensity = 0; this.uniforms.uTransl.value = 0;
    } else {
      if (!Number.isFinite(sun.azimuth) || !Number.isFinite(sun.altitude)) throw new TypeError('maplibre-trees: sun azimuth and altitude must be numbers');
      const az = (sun.azimuth * Math.PI) / 180, al = (Math.max(-2, sun.altitude) * Math.PI) / 180;
      const d = new THREE.Vector3(Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)).normalize();
      const up = Math.max(0, Math.min(1, (sun.altitude + 1) / 6)), warm = Math.max(0, Math.min(1, (sun.altitude - 2) / 30));
      this.sun.position.copy(d);
      this.sun.color.set('#ff9d55').lerp(_c.set('#fff2dc'), warm);
      this.sun.intensity = 2.9 * up;
      this.ambient.intensity = 0;
      this.hemi.intensity = 0.5 + 1.2 * Math.max(0, Math.min(1, (sun.altitude + 6) / 30));
      this.hemi.color.set('#9fb4d6').lerp(_c.set('#c4d8f0'), warm);
      this.uniforms.uTransl.value = 0.55;
    }
    this.uniforms.uSun.value.copy(this.sun.position).normalize();
    this.uniforms.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
    this.baked = false;
    this.map?.triggerRepaint();
  }

  // ---------------------------------------------------------------- events

  /** Adds a listener for 'ready' or 'error'. Returns the layer. */
  on<K extends keyof TreesEventMap>(type: K, listener: (e: TreesEventMap[K]) => void): this { this.listeners[type].add(listener); return this; }
  /** Removes a listener added with `on`. Returns the layer. */
  off<K extends keyof TreesEventMap>(type: K, listener: (e: TreesEventMap[K]) => void): this { this.listeners[type].delete(listener); return this; }
  private emit<K extends keyof TreesEventMap>(type: K, e: TreesEventMap[K]) { for (const f of [...this.listeners[type]]) f(e); }

  // ---------------------------------------------------------------- MapLibre's side

  /** The MapLibre `CustomLayerInterface` hook when the layer is added: takes a Three.js renderer on the map's WebGL
   *  context, starts watching the terrain, makes the leaf texture, follows prefers-reduced-motion when `reducedMotion`
   *  is 'auto', and compiles the shaders. */
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.revision.watch(map as never);
    this.seenRevision = -1;
    if (!this.leafMap) { this.leafMap = leafTexture(); this.leafMat.map = this.leafMap; this.leafMat.needsUpdate = true; }
    if (this.opts.reducedMotion === 'auto' && typeof window !== 'undefined' && window.matchMedia) {
      this.media = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.media.addEventListener?.('change', this.onMedia);
      this.reduced = this.media.matches;
    }
    this.compile();
  }

  /** The MapLibre `CustomLayerInterface` hook when the layer is removed: stops watching the terrain and the
   *  reduced-motion setting, frees the card atlas and releases the renderer. The trees are kept (`dispose` frees
   *  them). */
  onRemove() {
    this.media?.removeEventListener?.('change', this.onMedia);
    this.media = undefined;
    this.revision.unwatch();
    this.atlas?.dispose(); this.atlas = undefined; this.baked = false;
    releaseMapRenderer(this.renderer);
    this.renderer = undefined;
    this.map = undefined;
  }

  /** Frees everything the layer holds on the GPU (call after removing it for good). */
  dispose() {
    this.generation++;
    this.disposeMeshes();
    this.barkMat.dispose(); this.leafMat.dispose();
    this.leafMap?.dispose(); this.leafMap = null;
    this.atlas?.dispose(); this.atlas = undefined;
  }

  private onMedia = (e: MediaQueryListEvent) => { this.reduced = e.matches; this.map?.triggerRepaint(); };

  /** The shaders compiled before the first draw where the browser can (off the main thread), so the frame the trees
   *  appear in does not stall. */
  private compile() {
    const r = this.renderer as (THREE.WebGLRenderer & { compileAsync?: THREE.WebGLRenderer['compileAsync'] }) | undefined;
    if (!this.built || !r) return;
    if (typeof r.compileAsync !== 'function') { this.compiled = true; return; }
    const gen = this.generation;
    r.compileAsync(this.scene, this.camera).then(() => { if (gen === this.generation) { this.compiled = true; this.map?.triggerRepaint(); } }, () => { this.compiled = true; });
  }

  /** The MapLibre `CustomLayerInterface` hook before the map draws: when some trees are cards and the card atlas is
   *  out of date (new trees, another season or light), bakes every variant's picture into it. */
  prerender() {
    const r = this.renderer;
    if (!r || !this.cards || this.baked || !this.built || !this.slots.length || !this.compiled) return;
    if (!this.levels.some((l) => l === CARD)) return;
    const { width, height } = atlasSize(this.slots.length);
    if (!this.atlas || this.atlas.width !== width || this.atlas.height !== height) {
      this.atlas?.dispose();
      this.atlas = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    }
    r.resetState();
    bakeAtlas(r, this.atlas, this.slots.map((s) => ({
      bark: s.bark!.geometry, leaves: s.leaves!.geometry, hw: s.hw,
      leaf: new THREE.Color().setRGB(...hexToRgb(s.species.summer), THREE.SRGBColorSpace),
      barkColor: new THREE.Color().setRGB(...hexToRgb(s.species.bark), THREE.SRGBColorSpace),
      autumn: new THREE.Color().setRGB(...hexToRgb(s.species.autumn), THREE.SRGBColorSpace),
    })), this.uniforms, this.leafMap, [this.sun, this.ambient, this.hemi]);
    r.resetState();
    const old = this.cards.material as THREE.Material;
    this.cards.material = cardMaterial(this.atlas.texture);
    old.dispose();
    this.baked = true;
    this.cards.visible = true;
  }

  /** The MapLibre `CustomLayerInterface` draw: seats the trees on the terrain, picks each tree's level of detail, sets
   *  the wind and draws the trees. Draws nothing outside `minZoom` and `maxZoom`, on the globe when `globe` is false,
   *  or before the shaders are compiled. */
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const map = this.map;
    if (!this.renderer || !map || !this.built || !this.order.length) return;
    const zoom = map.getZoom();
    if (this.opts.minZoom !== undefined && zoom < this.opts.minZoom) return;
    if (this.opts.maxZoom !== undefined && zoom >= this.opts.maxZoom) return;
    const globe = args.defaultProjectionData.projectionTransition > 0;
    if (globe && !this.opts.globe) return;
    this.settleGrounds(false);
    const origin = globe ? this.globeOrigin : this.mercOrigin;
    const vp = setLayerCamera(this.camera, args, origin, this.vp).elements;
    const c = map.getCanvas();
    this.lodFrame(vp, c.clientWidth || c.width, c.clientHeight || c.height);
    if (!this.compiled) { map.triggerRepaint(); return; }
    const moving = !this.reduced && this.wind > 0;
    this.uniforms.uTime.value = moving ? this.clock.now() : 0;
    this.uniforms.uWind.value = moving ? this.wind : 0;
    // the eye in the layer's meters, for the light through the leaves: inverse(VP) x (0, 0, 1, 0)
    _v4.set(0, 0, 1, 0).applyMatrix4(_inv.copy(this.vp).invert());
    if (Math.abs(_v4.w) > 1e-12) this.uniforms.uEye.value.set(_v4.x / _v4.w, _v4.y / _v4.w, _v4.z / _v4.w);
    else this.uniforms.uEye.value.set(0, 0, 1e5);
    if (this.cards && !this.baked && this.levels.some((l) => l === CARD)) map.triggerRepaint();
    drawLayer(this.renderer, this.scene, this.camera, args, origin, this.vp);
    if (moving && this.anyFull) map.triggerRepaint();
  }

  // ---------------------------------------------------------------- ground, levels, instances

  /** Reads the grounds when the terrain changed (all) or, every few frames, while some are unknown. */
  private settleGrounds(force: boolean) {
    const map = this.map;
    if (!map || !this.grounds.length) return;
    const rev = this.revision.value, all = rev !== this.seenRevision;
    if (!all && !this.unknown) return;
    if (!all && !force && ++this.frames % 8 !== 0) return;
    this.seenRevision = rev;
    if (!readGrounds(map as unknown as GroundMap, this.grounds, all)) return;
    let unknown = 0;
    for (let k = 0; k < this.grounds.length; k++) {
      const g = this.grounds[k].ground;
      if (g === null) unknown++;
      this.boxes[k * BOX + 2] = g ?? NaN;
      this.matrixOf(k);
    }
    this.unknown = unknown;
    this.dirty = true;
    map.triggerRepaint();
  }

  private matrixOf(k: number) {
    const t = this.records[this.order[k]], s = this.slots[this.slotOf[k]];
    const g = this.boxes[k * BOX + 2], h = t.height, sxy = t.crown !== null ? t.crown / (2 * s.hw) : h;
    _m.compose(_p.set(this.boxes[k * BOX], this.boxes[k * BOX + 1], Number.isFinite(g) ? g : 0), _q.setFromAxisAngle(_z, t.rot), _s.set(sxy, sxy, h));
    _m.toArray(this.full, k * 16);
  }

  /** The levels for this frame's matrix (only when it moved or the trees changed); the instance buffers written only
   *  when a level changed. Returns whether they were written. */
  lodFrame(vp: ArrayLike<number>, viewW: number, viewH: number): boolean {
    if (!this.order.length) return false;
    if (!this.dirty && !matrixMoved(vp, this.lastVp)) return false;
    for (let i = 0; i < 16; i++) this.lastVp[i] = vp[i];
    const wasDirty = this.dirty;
    this.dirty = false;
    if (this.lod.enabled) treeLevels(vp, this.boxes, viewW, viewH, this.lod, this.levels);
    else for (let k = 0; k < this.order.length; k++) this.levels[k] = Number.isFinite(this.boxes[k * BOX + 2]) ? FULL : NONE;
    let changed = wasDirty;
    for (let k = 0; k < this.levels.length && !changed; k++) if (this.levels[k] !== this.shown[k]) changed = true;
    if (!changed) return false;
    this.place();
    return true;
  }

  private place() {
    const counts = new Array<number>(this.slots.length).fill(0);
    let c = 0, anyFull = false;
    const cell = this.cards?.geometry.getAttribute('aCell') as THREE.InstancedBufferAttribute | undefined;
    const nv = this.slots.length;
    for (let k = 0; k < this.order.length; k++) {
      const lv = this.levels[k], si = this.slotOf[k], s = this.slots[si];
      this.shown[k] = lv;
      if (lv === FULL && s.bark && s.leaves && s.autumn) {
        const j = counts[si]++;
        (s.bark.instanceMatrix.array as Float32Array).set(this.full.subarray(k * 16, k * 16 + 16), j * 16);
        (s.leaves.instanceMatrix.array as Float32Array).set(this.full.subarray(k * 16, k * 16 + 16), j * 16);
        (s.bark.instanceColor!.array as Float32Array).set(this.barkRGB.subarray(k * 3, k * 3 + 3), j * 3);
        (s.leaves.instanceColor!.array as Float32Array).set(this.leafRGB.subarray(k * 3, k * 3 + 3), j * 3);
        (s.autumn.array as Float32Array).set(this.autRGB.subarray(k * 3, k * 3 + 3), j * 3);
        anyFull = true;
      } else if (lv === CARD && this.cards && cell) {
        const t = this.records[this.order[k]], h = t.height, w = 2 * this.boxes[k * BOX + 4];
        _m.compose(_p.set(this.boxes[k * BOX], this.boxes[k * BOX + 1], this.boxes[k * BOX + 2]), _q.setFromAxisAngle(_z, t.rot), _s.set(w, w, h));
        this.cards.setMatrixAt(c, _m);
        const a = atlasCell(si, nv);
        cell.setXYZW(c, a.u, a.v, a.w, a.h);
        // the tree's shade over its species' color the picture was baked with
        this.cards.setColorAt(c, _c.setRGB(t.shade, t.shade, t.shade));
        c++;
      }
    }
    this.slots.forEach((s, si) => {
      for (const m of [s.bark, s.leaves]) {
        if (!m) continue;
        m.count = counts[si]; m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      if (s.autumn) s.autumn.needsUpdate = true;
    });
    if (this.cards) {
      this.cards.count = c; this.cards.instanceMatrix.needsUpdate = true;
      if (this.cards.instanceColor) this.cards.instanceColor.needsUpdate = true;
      if (cell) cell.needsUpdate = true;
    }
    this.anyFull = anyFull;
  }

  /** Counts of the last frame: trees per level, trees waiting for their ground, draw calls, triangles. */
  stats(): TreesStats {
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    let draws = 0, triangles = 0;
    for (const s of this.slots) for (const m of [s.bark, s.leaves]) if (m && m.count > 0) { draws++; triangles += tris(m.geometry) * m.count; }
    if (this.cards && this.cards.count > 0 && this.cards.visible) { draws++; triangles += tris(this.cards.geometry) * this.cards.count; }
    const t = tally(this.shown, this.order.length);
    return { trees: this.order.length, variants: this.slots.length, full: t.full, card: t.card, none: t.none, waitingForGround: this.unknown, draws, triangles };
  }

  private disposeMeshes() {
    for (const s of this.slots) for (const m of [s.bark, s.leaves]) if (m) { this.group.remove(m); m.geometry.dispose(); m.dispose(); }
    if (this.cards) { this.group.remove(this.cards); this.cards.geometry.dispose(); (this.cards.material as THREE.Material).dispose(); this.cards.dispose(); this.cards = undefined; }
    this.baked = false;
  }
}

