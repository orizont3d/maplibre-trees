// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The worker that grows tree variants off the main thread: a message of generator options in, the arrays out
// (transferred, not copied), in the same order; an error sends { error }. Start it with
// `new Worker(new URL('@orizont3d/maplibre-trees/grow-worker', import.meta.url), { type: 'module' })` or let the layer
// start it (`worker: 'auto'`).
import { growArrays, transferables, type GrownArrays } from './grow.js';
import type { GeneratorOptions } from './vendor/ez-tree/generator.js';

interface WorkerScope { onmessage: ((e: MessageEvent<GeneratorOptions[]>) => void) | null; postMessage(m: unknown, transfer: ArrayBuffer[]): void }
const scope = globalThis as unknown as WorkerScope;

scope.onmessage = (e) => {
  try {
    const out: GrownArrays[] = e.data.map((o) => growArrays(o));
    scope.postMessage({ out }, out.flatMap(transferables));
  } catch (err) {
    scope.postMessage({ error: String(err) }, []);
  }
};
