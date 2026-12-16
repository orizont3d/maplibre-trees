# Browser testing

What to check by hand in the demo (`npm run demo`, then open the address it prints). Each release or change adds a section.

## US English names; only the current setData reports an error

1. Every public name is now in US English (`center`, `meters`, `color`, ...). The demo opens exactly as before: same place, same view, same colors and controls; the DevTools console shows no errors.
2. Season, wind and reduced motion behave as before. Two `setData` calls in a row are not reachable from the demo; the unit tests cover them.

## Reduced motion kept when the layer is removed and added again

The demo does not remove and add the layer, so the kept override is covered by `test/trees-layer.test.ts`. In the demo, check that nothing else changed:

1. DevTools, Rendering panel, "Emulate CSS media feature prefers-reduced-motion: reduce", then reload: the trees stand still, the note says so and the wind switch is disabled.
2. Back to "No emulation", reload: the crowns sway again.

## 0.1.0: first release

1. The map opens near Innsbruck, tilted, with the hillshade and a light green park. The trees appear once the terrain under them has loaded: none at sea level under the relief, none popping up from below.
2. About 3,000 trees stand in the park, none in the pond, none outside the outline, no two touching at the trunk. They stand on the slope, each on its own ground: no floating, no sinking.
3. Species read apart: tall narrow poplars, white-barked birches, broad oaks, round maples and lindens.
4. Reload the page: exactly the same trees in the same places with the same shapes (seeded).
5. Drag the day slider through the year: bare branches in winter, white and pink blossom and fresh green in mid April, deep green in summer, yellow, rust and brown from October, leaves thinning in November. The trees never disappear or jump while dragging; the text under the slider names the date and season, and a screen reader announces it.
6. The crowns sway gently. Untick "Wind": they stand still. With the system setting "reduce motion" on, they start still, the note says so and the wind switch is disabled.
7. Zoom out and in: near trees are full, far ones are flat cards of the same look (colors and season match); there is no flicker at the switch when the camera drifts slowly.
8. Tick "Frame counter": on a laptop with an integrated GPU (AMD 610M), the frames per second stay smooth (target 50 or more) with the whole park in view at pitch 60, and while panning. Note the counts of full trees, cards and draw calls it shows.
9. Keyboard only: Tab reaches the slider, the wind switch and the frame counter switch, each with a visible focus ring; arrow keys move the slider a day at a time.
10. The list under "What is drawn" gives the species and their counts, and says the heights are illustrative.
11. Pitch to 80 and rotate around the park: no tree is cut or missing at the edges of the screen; trees behind the camera do not draw in front.
12. DevTools console: no errors or warnings from the layer (the worker loads; if it cannot, the trees still appear, grown on the main thread).
