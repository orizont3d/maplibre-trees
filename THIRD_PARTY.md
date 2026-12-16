# Third-party notes

The code of this package is original work, MIT. One part is ported from third-party code, below.

| Source | License | What is used |
| --- | --- | --- |
| ez-tree 1.1.0 by Daniel Greenheck (https://github.com/dgreenheck/ez-tree) | MIT (text below) | `src/vendor/ez-tree/generator.ts`: the tree generator ported to TypeScript (geometry only: its materials, wind shader, trellis and Three.js group left out; the branching, the random sequence and the vertex order kept, checked against the original to give identical geometry). `src/vendor/ez-tree/presets.ts`: its five presets as data (the geometry fields only). The species shapes in `src/species.ts` are changes over these presets. |
| ez-tree's bark and leaf textures | not included | Left out: their license was not established for redistribution. The leaf card picture is drawn in code (`leafTexture`), the bark is shaded in the shader; no image file ships. |
| R. Bridson, "Fast Poisson Disk Sampling in Arbitrary Dimensions", SIGGRAPH 2007 sketch | paper | The algorithm of `poissonDisk`; no code copied. |
| three.js | MIT | Imported at run time from the `three` peer dependency; not copied. |
| MapLibre GL JS | BSD-3-Clause | Imported from the `maplibre-gl` peer dependency. |
| Contributor Covenant 2.1 | CC BY 4.0 | The text of CODE_OF_CONDUCT.md. |
| MapLibre demo tiles and terrain (demo only) | see https://demotiles.maplibre.org | The demo's style and DEM tiles, loaded at run time; the elevation data is AW3D30 by JAXA, credited on the map. The demo's park is synthetic. |

## ez-tree license

```
MIT License

Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
