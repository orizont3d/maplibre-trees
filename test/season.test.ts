// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { checkSeason, dayOfYear, hemisphereOf, mixSeason, SEASON_NEUTRAL, seasonAt, seasonName } from '../src/season.js';

describe('the season by date and hemisphere', () => {
  it('counts the day of the year (29 February as 28) and refuses what is not a date', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-31')).toBe(365);
    expect(dayOfYear('2028-02-29')).toBe(dayOfYear('2028-02-28'));
    expect(dayOfYear(new Date(Date.UTC(2026, 6, 15)))).toBe(196);
    expect(() => dayOfYear('15 July')).toThrow();
    expect(() => dayOfYear(new Date('nope'))).toThrow();
  });

  it('north: bare in January, blossoms in mid April, full and green in July, colored in late October', () => {
    const jan = seasonAt('2026-01-15'), apr = seasonAt('2026-04-15'), jul = seasonAt('2026-07-15'), oct = seasonAt('2026-10-28');
    expect(jan.leaf).toBe(0);
    expect(apr.bloom).toBeGreaterThan(0.4); expect(apr.fresh).toBeGreaterThan(0.9); expect(apr.leaf).toBeGreaterThan(0); expect(apr.leaf).toBeLessThan(1);
    expect(jul).toEqual({ leaf: 1, bloom: 0, fresh: 0, autumn: 0, snow: 0 });
    expect(oct.autumn).toBeGreaterThan(0.8); expect(oct.leaf).toBeGreaterThan(0.5);
    expect(seasonAt('2026-12-10').leaf).toBe(0);
  });

  it('south: the same dates half a year apart', () => {
    expect(seasonAt('2026-07-15', 'south').leaf).toBe(0);
    expect(seasonAt('2026-01-15', 'south')).toEqual({ leaf: 1, bloom: 0, fresh: 0, autumn: 0, snow: 0 });
    expect(seasonAt('2026-10-15', 'south').bloom).toBeGreaterThan(0.3);
    expect(seasonName('2026-07-15', 'north')).toBe('summer');
    expect(seasonName('2026-07-15', 'south')).toBe('winter');
    expect(seasonName('2026-04-20', 'north')).toBe('spring');
    expect(seasonName('2026-04-20', 'south')).toBe('autumn');
    expect(hemisphereOf(-33.9)).toBe('south');
    expect(hemisphereOf(46.77)).toBe('north');
  });

  it('never makes snow from a date; the blossoms follow the peak asked', () => {
    for (let m = 1; m <= 12; m++) expect(seasonAt(`2026-${String(m).padStart(2, '0')}-15`).snow).toBe(0);
    expect(seasonAt('2026-04-15', 'north', 0).bloom).toBe(0);
  });

  it('changes smoothly from day to day (no jump)', () => {
    let prev = seasonAt('2026-01-01');
    for (let d = 2; d <= 365; d++) {
      const date = new Date(Date.UTC(2026, 0, d)), s = seasonAt(date);
      for (const k of ['leaf', 'bloom', 'fresh', 'autumn'] as const) expect(Math.abs(s[k] - prev[k])).toBeLessThan(0.12);
      prev = s;
    }
  });

  it('mixes and checks states', () => {
    const half = mixSeason(SEASON_NEUTRAL, { leaf: 0, bloom: 0, fresh: 0, autumn: 1, snow: 4 }, 0.5);
    expect(half).toEqual({ leaf: 0.5, bloom: 0, fresh: 0, autumn: 0.5, snow: 2 });
    expect(checkSeason({ leaf: 2, snow: -1 })).toEqual({ leaf: 1, bloom: 0, fresh: 0, autumn: 0, snow: 0 });
    expect(() => checkSeason({ leaf: NaN })).toThrow(/leaf/);
  });
});
