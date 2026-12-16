# @orizont3d/maplibre-trees

Draw thousands of procedural 3D trees on a MapLibre map from GeoJSON points, each grown from a seed, instanced with level of detail, standing on the terrain, with seasons and a light wind.

**Live demo:** https://orizont3d.github.io/maplibre-trees/

Works with MapLibre GL JS. Not affiliated with or endorsed by the MapLibre project.
Part of the Orizont family, the open engine behind MapTheClouds Map Stories, by MapTheClouds.
Extracted from the Orizont engine (https://github.com/orizont3d/orizont).

## Install

```sh
npm install @orizont3d/maplibre-trees maplibre-gl three
```

`maplibre-gl` (5 or 6) and `three` (0.170 or later) are peer dependencies. It uses `@orizont3d/maplibre-three-models` for the map frame, the terrain reads and the shared renderer.

## Example

```js
import { Map } from 'maplibre-gl';
import { TreesLayer, plantTrees } from '@orizont3d/maplibre-trees';

const map = new Map({ container: 'map', style: 'https://demotiles.maplibre.org/style.json', center: [11.39, 47.27], zoom: 16, pitch: 60 });
const park = { type: 'Polygon', coordinates: [[[11.388, 47.268], [11.392, 47.268], [11.392, 47.272], [11.388, 47.272], [11.388, 47.268]]] };
const data = plantTrees(park, { minDistance: 6, density: 120, seed: 7, species: { linden: 2, maple: 1 } });
const trees = new TreesLayer({ id: 'trees', data, season: { date: new Date() } });

map.on('load', () => map.addLayer(trees));
trees.on('ready', () => console.log(trees.summary()));
```

## Input

A GeoJSON `FeatureCollection` of `Point` features (or an array of them). Properties, all optional, renamed with `properties`:

| Property | | When missing |
| --- | --- | --- |
| `species` | An id (`linden`), common name (`Silver birch`), scientific name (`Acer platanoides`) or a genus the catalog knows (`Tilia x europaea` is a linden). | The `generic` tree. |
| `height` | Meters, above 0. | Drawn at the species' typical height (illustrative; `heightFromData: false` on the record), or left out with `missingHeight: 'skip'`. |
| `crown_diameter` | Meters, above 0. | The variant's own proportions. |
| `seed` | An integer. | The feature `id`, else its coordinates. |

A wrong value (a negative height, a latitude past 90) leaves that tree out, listed with its reason by `skippedFeatures()`; it is never fixed silently.

## API

### `new TreesLayer(options)`

A MapLibre `CustomLayerInterface` (`renderingMode: '3d'`) in the map's own WebGL context.

| Option | Default | |
| --- | --- | --- |
| `id` | required | The layer id. |
| `data` | none | The trees (see Input). |
| `properties` | `species`, `height`, `crown_diameter`, `seed` | Other property names. |
| `species` | `SPECIES` | Your own catalog (`TreeSpecies` entries: a base preset and its changes, colors, typical heights). |
| `seed` | `1` | The variants' shapes and every tree's turn and shade follow from it. Same seed, same trees. |
| `variantsPerSpecies` | `3` | Shapes grown per species; each tree takes one by its seed. |
| `detail` | `'lite'` | `'full'` keeps the presets' detail (heavier). |
| `lod` | on | `{ fullPx, cardPx, hysteresis, radius }`: full trees from `fullPx` CSS pixels across, cards below, nothing under `cardPx`. `false`: every tree full. |
| `season` | summer | A state `{ leaf, bloom, fresh, autumn, snow }` or `{ date, hemisphere?, bloom? }` (the hemisphere from the trees' latitude when not given). |
| `wind` | `0.6` | The sway; 0 is still. |
| `clock` | the browser's | `{ now(): number }` in seconds, for the wind (`ManualClock` from `@orizont3d/maplibre-three-models` for video export). |
| `reducedMotion` | `'auto'` | Follows `prefers-reduced-motion` (no wind); `true` or `false` to force. |
| `minZoom`, `maxZoom` | none | Not drawn outside them. |
| `globe` | `true` | Draw on the globe projection too. |
| `worker` | `'auto'` | Where the variants grow: the package's worker, `'off'` (main thread), or `() => new Worker(...)` for bundlers that need it spelled out. Without a worker the same geometry is grown on the main thread. |

Methods: `setData(data)` (a promise, resolved once grown), `ready()`, `setSeason(season)`, `getSeason()`, `setWind(n)`, `setReducedMotion(on)`, `setSun({ azimuth, altitude } | null)`, `trees()`, `summary()`, `skippedFeatures()`, `stats()`, `dispose()`. Events: `layer.on('ready' | 'error', listener)`.

### Planting

- `poissonDisk(polygon, { minDistance, density?, max?, margin?, seed? })`: `[lng, lat]` points inside a Polygon or MultiPolygon (holes kept empty), every two at least `minDistance` meters apart, thinned evenly to `density` trees per hectare. Pure and seeded. Also at `@orizont3d/maplibre-trees/placement`, with no Three.js or MapLibre import.
- `plantTrees(polygon, { ...same, species: { linden: 3, maple: 1 } })`: the same as a GeoJSON FeatureCollection with a species (by weight) and a seed on each tree, marked `planted: true`.
- `areaM2(polygon)`, `inPolygon(point, rings)`.

### Seasons

`seasonAt(date, hemisphere?)` gives the state for a date: bare in winter, blossoms and fresh green in April, full green in summer, each species' own autumn color from October, the leaves dropping in November (half a year later in the south). `seasonName(date, hemisphere?)` gives the season's name. Snow is never derived from a date: give a depth in centimeters (`{ snow: 4 }`) from your own weather data.

### Species

`SPECIES`: linden, maple, horse-chestnut, birch, poplar, hornbeam, oak, black-locust and generic, each a shape after the species' habit, with bark, summer and autumn colors. `findSpecies(name)` matches a record to them.

## Performance

- Two draw calls per variant (bark, leaves) plus one for every far tree (cards), whatever the number of trees.
- The wind, the season and the light are shader uniforms. The instance buffers are written only when a tree changes level of detail (the camera moved far enough) or its ground arrives, never every frame.
- The target is 5,000 trees moving smoothly on a laptop with an integrated GPU; `stats()` and the demo's frame counter show what is drawn.

## Accessibility

The layer is a picture: give the page a text alternative. `summary()` lists the species and their counts (and how many heights come from the data); the demo shows it next to the map. With `prefers-reduced-motion` the trees stand still; `setReducedMotion(on)` overrides it, also after the layer is removed and added again.

Errors: a wrong argument throws at once, a `TypeError` for the wrong kind (a missing id, not a number, not a place) and a `RangeError` for a value not allowed (out of range, an unknown name); a failure while growing is an `Error`, passed to the `error` event. Every message starts with `maplibre-trees:`.

## Limits

- The trees are illustrative: a procedural tree is not a survey of a real one. Where heights are missing, the drawn size is the species' typical range. Label planted trees (from `plantTrees`) as drawn by rule.
- Broadleaved species only; no conifers yet.
- Each tree is placed in a local frame around the trees' center: very wide extents (tens of kilometers) on the globe drift slightly from the curve.
- No picking or shadows yet.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup, the checks a change must pass and the sign-off. Please follow the [code of conduct](CODE_OF_CONDUCT.md), and report security issues privately as in [SECURITY.md](SECURITY.md).

## License

MIT. The tree generator is ported from ez-tree (MIT); see THIRD_PARTY.md.
