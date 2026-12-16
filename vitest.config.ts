// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // One copy of three and maplibre-gl, also for the linked sibling package
  resolve: { dedupe: ['three', 'maplibre-gl'] },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // The family packages are inlined so that vi.mock reaches them also when they come from the registry.
    server: { deps: { inline: [/@orizont3d\//] } },
  },
});
