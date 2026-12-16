// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  // GitHub Pages serves the demo under /<repo>/: the Pages workflow sets DEMO_BASE.
  base: process.env.DEMO_BASE ?? '/',
  // One copy of three and maplibre-gl, also for the linked sibling package
  resolve: { dedupe: ['three', 'maplibre-gl'] },
  worker: { format: 'es' },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
});
