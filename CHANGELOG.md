# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-25

First public release.

### Added

- `TreesLayer`: procedural 3D trees from GeoJSON points (species, height, crown diameter, seed), as a MapLibre custom layer.
- Seeded: the same seed grows the same trees. Variants grown in a worker when the browser can, the same geometry otherwise.
- Instanced, with level of detail: near trees full, far ones as baked cards, two draws per variant plus one for all cards.
- Seated on the terrain: a tree is not drawn while its ground is unknown, and is seated when the DEM tile arrives.
- Seasons by date and hemisphere (bare, blossom, fresh green, summer, autumn colors, leaf drop), as shader uniforms; snow only from a given depth.
- A light wind in the vertex shader on an injectable clock; still with reduced motion.
- `poissonDisk` and `plantTrees`: seeded planting inside a polygon with a least distance and a density.
- Nine species shapes (eight broadleaved species and a generic tree).

[0.1.0]: https://github.com/orizont3d/maplibre-trees/releases/tag/v0.1.0
