// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', 'src');
const ALLOWED = [/^three$/, /^maplibre-gl$/, /^@orizont3d\/maplibre-three-models$/, /^\.{1,2}\/[\w./-]+\.js$/];
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });

describe('package boundary', () => {
  it('src imports only its own files and the declared dependencies (three, maplibre-gl, maplibre-three-models)', () => {
    const bad: string[] = [];
    for (const f of files(SRC).filter((n) => n.endsWith('.ts'))) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        const spec = m[1] ?? m[2];
        if (!ALLOWED.some((r) => r.test(spec))) bad.push(`${relative(SRC, f)}: ${spec}`);
        if (spec.startsWith('.') && !join(f, '..', spec).startsWith(SRC)) bad.push(`${relative(SRC, f)}: ${spec} leaves src`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('src keeps no local paths, app storage or random numbers', () => {
    for (const f of files(SRC)) {
      const text = readFileSync(f, 'utf8');
      expect(text).not.toMatch(/\/home\/|localStorage|Math\.random/);
    }
  });
});
