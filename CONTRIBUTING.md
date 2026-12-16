# Contributing

Thank you for helping. Open an issue first for anything bigger than a small fix.

- Setup: `npm install`, then `npm run build`, `npm test` and `npx tsc --noEmit` must all pass. `npm run demo` starts the demo.
- Tests run without WebGL: a fake map and a fake renderer (see `test/helpers.ts`), synthetic parks built in code.
- Everything is seeded: no unseeded random numbers, so the same seed gives the same trees.
- An unknown value is null, never 0: a tree whose ground is not known yet is not drawn; a missing height is said to be missing.
- Nothing is rewritten per frame: what moves goes through shader uniforms.
- Text in English (US), with a plain hyphen and no long dashes.
- Sign your commits off (Developer Certificate of Origin): `git commit -s` adds `Signed-off-by: Your Name <you@example.com>`, which says you wrote the change or have the right to submit it under the MIT license.
- Contact for conduct or security matters: alexa@maptheclouds.com.
