// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Tree records from GeoJSON points: where each tree stands, its species, height, crown and seed. A value the record
// does not have stays null (the layer then draws the species' illustrative size and says so in `heightFromData`); a
// value that is there but wrong (a negative height, a coordinate out of range) is reported, never silently fixed.
import { findSpecies, SPECIES, type TreeSpecies } from './species.js';
import { hash01, hashString } from './hash.js';

/** A GeoJSON Point feature (or a plain point) of a tree. */
export interface TreePointFeature {
  /** 'Feature', or absent for a plain point. */
  type?: 'Feature';
  /** Kept as the record's `id`; hashed into the tree's seed when the properties give no seed. A null or empty id
   *  (some files carry `"id": null`) is no id: the seed then comes from the place. */
  id?: string | number;
  /** A Point, [longitude, latitude] in degrees. Null or another type is skipped ('not a Point'). */
  geometry: { type: 'Point'; coordinates: number[] } | null;
  /** The tree's attributes (their names in `ReadOptions.properties`); null or absent: none. */
  properties?: Record<string, unknown> | null;
}
/** A GeoJSON FeatureCollection of tree points. */
export interface TreePointCollection {
  /** Always 'FeatureCollection'. */
  type: 'FeatureCollection';
  /** The trees, one Point feature each. */
  features: TreePointFeature[]
}

/** Which properties hold what. */
export interface TreeProperties {
  /** The property with the species name (matched in the catalog). */
  species: string;
  /** The property with the height in meters. */
  height: string;
  /** The property with the crown diameter in meters. */
  crown: string;
  /** The property with the tree's own seed. */
  seed: string
}
/** The property names read when `ReadOptions.properties` does not name them: 'species', 'height', 'crown_diameter' and
 *  'seed'. */
export const DEFAULT_PROPERTIES: Readonly<TreeProperties> = Object.freeze({ species: 'species', height: 'height', crown: 'crown_diameter', seed: 'seed' });

/** One tree as the layer draws it. */
export interface TreeRecord {
  /** Its index in the input's features. */
  index: number;
  /** The feature's id, or null when it has none. */
  id: string | number | null;
  /** Longitude, degrees. */
  lng: number;
  /** Latitude, degrees. */
  lat: number;
  /** The species matched in the catalog (its `generic` tree when nothing matches). */
  species: TreeSpecies;
  /** The species name the record gave (null when none). */
  speciesFromData: string | null;
  /** Height in meters: from the data, or drawn from the species' typical range when the data has none. */
  height: number;
  /** True when the height came from the data, false when it was drawn from the species' typical range. */
  heightFromData: boolean;
  /** Crown diameter in meters, or null (the variant's own proportions). */
  crown: number | null;
  /** The tree's seed (an unsigned 32-bit integer): its own seed property, else a hash of its id or of its coordinates,
   *  mixed with the layer's seed. */
  seed: number;
  /** Turn about its vertical axis, radians, from its seed. */
  rot: number;
  /** Its colors' brightness factor, 0.82..1.18, from its seed. */
  shade: number;
  /** Its season timing hash, 0..1, from its seed: whether its leaves turn a little earlier or later than the others. */
  timing: number;
}

/** Options of `readTrees`. */
export interface ReadOptions {
  /** The property names that differ from `DEFAULT_PROPERTIES`. */
  properties?: Partial<TreeProperties>;
  /** The species catalog the names are matched in. Default: the package's `SPECIES`. */
  catalog?: Record<string, TreeSpecies>;
  /** A record without a height: 'species' (default) draws one from the species' typical range (by its seed,
   *  illustrative); 'skip' leaves the tree out. */
  missingHeight?: 'species' | 'skip';
  /** Mixed into every tree's seed. Default 0. */
  seed?: number;
}

/** What `readTrees` returns. */
export interface ReadResult {
  /** The trees, in the input's order. */
  trees: TreeRecord[];
  /** The features left out: their index in the input and why. */
  skipped: { index: number; reason: string }[]
}

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

/** The trees of a FeatureCollection (or a list of features). Pure. Throws when the input is neither. */
export function readTrees(input: TreePointCollection | TreePointFeature[] | null | undefined, opts: ReadOptions = {}): ReadResult {
  const features = Array.isArray(input) ? input : input?.features;
  if (!Array.isArray(features)) throw new TypeError('maplibre-trees: expected a GeoJSON FeatureCollection of points or an array of features');
  const P = { ...DEFAULT_PROPERTIES, ...(opts.properties ?? {}) };
  const catalog = opts.catalog ?? SPECIES;
  const generic = catalog.generic ?? SPECIES.generic;
  const layerSeed = Math.round(opts.seed ?? 0);
  const trees: TreeRecord[] = [], skipped: ReadResult['skipped'] = [];
  features.forEach((f, index) => {
    const g = f?.geometry;
    if (!g || g.type !== 'Point' || !Array.isArray(g.coordinates)) { skipped.push({ index, reason: 'not a Point' }); return; }
    const [lng, lat] = g.coordinates;
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 540) { skipped.push({ index, reason: 'coordinates out of range' }); return; }
    const p = f.properties ?? {};
    const name = typeof p[P.species] === 'string' && (p[P.species] as string).trim() ? (p[P.species] as string) : null;
    const species = findSpecies(name, catalog) ?? generic;
    const rawSeed = p[P.seed];
    const own = num(rawSeed);
    const seed = ((own !== null ? Math.round(own) : f.id !== undefined && f.id !== null && f.id !== '' ? hashString(String(f.id)) : hashString(`${lng.toFixed(7)},${lat.toFixed(7)}`)) ^ Math.imul(layerSeed, 0x9e3779b1)) >>> 0;
    let height = num(p[P.height]);
    if (height !== null && !(height > 0)) { skipped.push({ index, reason: 'height is not above 0' }); return; }
    const heightFromData = height !== null;
    if (height === null) {
      if (opts.missingHeight === 'skip') { skipped.push({ index, reason: 'no height' }); return; }
      const [lo, hi] = species.height;
      height = lo + (hi - lo) * hash01(seed, 2, 17);
    }
    const crownRaw = p[P.crown];
    let crown = crownRaw === undefined || crownRaw === null || crownRaw === '' ? null : num(crownRaw);
    if (crownRaw !== undefined && crownRaw !== null && crownRaw !== '' && !(crown !== null && crown > 0)) { skipped.push({ index, reason: 'crown diameter is not above 0' }); return; }
    if (crown !== null && !(crown > 0)) crown = null;
    trees.push({
      index, id: f.id ?? null, lng, lat, species, speciesFromData: name, height, heightFromData, crown, seed,
      rot: hash01(seed, 3, 17) * Math.PI * 2, shade: 0.82 + 0.36 * hash01(seed, 5, 17), timing: hash01(seed, 7, 17),
    });
  });
  return { trees, skipped };
}
