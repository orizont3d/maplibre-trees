// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The demo: a synthetic park of 3,000 trees planted by a seeded Poisson disk, on MapLibre's demo terrain, with a
// season slider, a wind switch and an optional frame counter.
import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { TreesLayer, plantTrees, localMeters, seasonName, SPECIES, type Position } from '../src/index.js';

const CENTER: Position = [11.3935, 47.2745];
maplibregl.setWorkerUrl(workerUrl);

// The park: an irregular outline about 600 by 450 m with a pond, in meters around the center
const L = localMeters(CENTER);
const ring = (pts: [number, number][]) => [...pts, pts[0]].map(([x, y]) => L.from(x, y));
const park = {
  type: 'Polygon' as const,
  coordinates: [
    ring([[-300, -200], [-60, -235], [260, -190], [310, 20], [240, 220], [-40, 240], [-280, 170], [-320, -40]]),
    ring([[-40, -40], [50, -60], [90, 10], [30, 60], [-50, 30]]),
  ],
};
const trees = plantTrees(park, { minDistance: 5, max: 3000, seed: 2026, species: { linden: 4, maple: 3, 'horse-chestnut': 2, birch: 2, oak: 2, hornbeam: 2, poplar: 1, 'black-locust': 1 } });

const map = new maplibregl.Map({ container: 'map', style: 'https://demotiles.maplibre.org/style.json', center: CENTER, zoom: 16.4, pitch: 64, bearing: -25, maxPitch: 80 });
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const DAY0 = Date.UTC(2026, 0, 1);
const dateOf = (day: number) => new Date(DAY0 + (day - 1) * 86400000);

const layer = new TreesLayer({
  id: 'trees', data: trees, season: { date: dateOf(196) }, minZoom: 13,
  worker: () => new Worker(new URL('../src/grow-worker.ts', import.meta.url), { type: 'module' }),
});

map.on('load', () => {
  map.addSource('dem', { type: 'raster-dem', url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json', tileSize: 256 });
  map.addSource('hillshade', { type: 'raster-dem', url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json', tileSize: 256 });
  map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade', paint: { 'hillshade-shadow-color': '#473b24' } });
  map.addSource('park', { type: 'geojson', data: park });
  map.addLayer({ id: 'park', type: 'fill', source: 'park', paint: { 'fill-color': '#b9d39a', 'fill-opacity': 0.55 } });
  map.setTerrain({ source: 'dem', exaggeration: 1 });
  map.addLayer(layer);
});

// The text alternative: what is drawn, species by species
layer.on('ready', (e) => {
  const list = $('summary');
  list.replaceChildren(...layer.summary().map((s) => {
    const li = document.createElement('li');
    li.textContent = `${SPECIES[s.species]?.name ?? s.name}: ${s.count.toLocaleString('en-US')} trees`;
    return li;
  }));
  $('status').textContent = `${e.trees.toLocaleString('en-US')} trees, planted at least 5 m apart. Heights are each species' typical range (the park has no measured heights).`;
});
layer.on('error', (e) => { $('status').textContent = `The trees could not be grown: ${e.error.message}`; });

const season = $<HTMLInputElement>('season'), seasonText = $('season-text');
const showSeason = () => {
  const d = dateOf(Number(season.value)), label = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const text = `${label}, ${seasonName(d, 'north')}`;
  season.setAttribute('aria-valuetext', text);
  seasonText.textContent = text;
  layer.setSeason({ date: d });
};
season.addEventListener('input', showSeason);
showSeason();

const wind = $<HTMLInputElement>('wind'), motion = $('motion');
const showMotion = () => {
  motion.textContent = layer.reducedMotion ? 'Your system asks for reduced motion: the trees stand still.' : '';
  wind.disabled = layer.reducedMotion;
};
wind.addEventListener('change', () => layer.setWind(wind.checked ? 0.6 : 0));
showMotion();

// The frame counter: frames drawn per second over the last half second (no aria-live: it changes all the time)
const showFps = $<HTMLInputElement>('show-fps'), fps = $('fps');
let frames = 0, since = performance.now(), timer = 0;
map.on('render', () => { frames++; });
showFps.addEventListener('change', () => {
  fps.hidden = !showFps.checked;
  clearInterval(timer);
  if (!showFps.checked) return;
  frames = 0; since = performance.now();
  timer = window.setInterval(() => {
    const now = performance.now(), s = layer.stats();
    fps.textContent = `${Math.round((frames * 1000) / (now - since))} frames per second; ${s.full} full trees, ${s.card} far cards, ${s.draws} draw calls`;
    frames = 0; since = now;
  }, 500);
});
