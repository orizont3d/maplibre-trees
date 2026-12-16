// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
export { TreesLayer, type SeasonInput, type TreesErrorEvent, type TreesEventMap, type TreesLayerOptions, type TreesReadyEvent, type TreesStats } from './trees-layer.js';
export { readTrees, DEFAULT_PROPERTIES, type ReadOptions, type ReadResult, type TreePointCollection, type TreePointFeature, type TreeProperties, type TreeRecord } from './points.js';
export { SPECIES, SPECIES_IDS, FRESH_LEAF, barkColor, findSpecies, leafColor, shapePreset, type BasePreset, type SpeciesShape, type TreeSpecies } from './species.js';
export {
  SEASON_NEUTRAL, checkSeason, dayOfYear, hemisphereOf, mixSeason, seasonAt, seasonName, seasonOnDay, smooth,
  type Hemisphere, type SeasonName, type TreeSeasonState,
} from './season.js';
export { CARD, FULL, NONE, TREE_LOD, levelFor, matrixMoved, screenSpan, tally, treeLevels, type Level, type TreeBoxes, type TreeLodOptions } from './lod.js';
export { crownNormals, growArrays, halfWidthOf, toGeometry, transferables, variantOptions, type Detail, type GeoArrays, type GrownArrays } from './grow.js';
export { growInWorker, type WorkerOption } from './grow-async.js';
export { areaM2, inPolygon, localMeters, plantTrees, poissonDisk, polygonsOf, type PlantOptions, type PoissonOptions, type PolygonInput, type Position } from './placement.js';
export { hash01, hashString, seededRandom } from './hash.js';
export { generateTree, optionsFrom, type GeneratorOptions } from './vendor/ez-tree/generator.js';
export { PRESETS } from './vendor/ez-tree/presets.js';
