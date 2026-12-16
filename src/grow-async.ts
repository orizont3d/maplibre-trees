// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Tree variants grown in a worker, so the first frame with trees does not stall. Where there is no Worker (tests, an
// old browser) or it fails or times out, the promise resolves with null and the caller grows them itself on the main
// thread (growArrays): the geometry is the same either way. One worker per call, closed after.
import type { GrownArrays } from './grow.js';
import type { GeneratorOptions } from './vendor/ez-tree/generator.js';

/** How the layer gets a worker: 'auto' starts the package's own, a function gives one, 'off' grows on the main thread. */
export type WorkerOption = 'auto' | 'off' | (() => Worker);

function startWorker(opt: WorkerOption): Worker | null {
  if (opt === 'off' || typeof Worker === 'undefined') return null;
  try {
    return typeof opt === 'function' ? opt() : new Worker(new URL('./grow-worker.js', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

/** The variants' arrays from a worker, in the order of `list`; null when no worker could grow them. */
export async function growInWorker(list: GeneratorOptions[], opt: WorkerOption = 'auto', timeoutMs = 8000): Promise<GrownArrays[] | null> {
  if (!list.length) return [];
  const w = startWorker(opt);
  if (!w) return null;
  try {
    return await new Promise<GrownArrays[]>((ok, fail) => {
      const t = setTimeout(() => fail(new Error('timeout')), timeoutMs);
      w.onmessage = (e: MessageEvent<{ out?: GrownArrays[]; error?: string }>) => { clearTimeout(t); if (e.data.out) ok(e.data.out); else fail(new Error(e.data.error)); };
      w.onerror = (e) => { clearTimeout(t); fail(new Error(e.message)); };
      w.postMessage(list);
    });
  } catch {
    return null;
  } finally {
    w.terminate();
  }
}
