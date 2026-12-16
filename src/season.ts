// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The trees' season as five numbers the shaders read (uniforms only: no geometry or attribute is rebuilt when the
// season changes). From a date and a hemisphere (seasonAt), or set by hand. The seasons are illustrative: a drawing of
// the temperate year for broadleaved trees, not an observation of any tree. Snow is never derived from a date: it is
// 0 unless the caller gives a depth (from weather data, for example).

/** The season the trees are drawn in: each number 0..1 except `snow`. */
export interface TreeSeasonState {
  /** The share of leaf cards kept (0 = bare branches). */
  leaf: number;
  /** The share of blossoms (white to light pink) among the cards. */
  bloom: number;
  /** How far the leaves have turned toward the fresh spring green. */
  fresh: number;
  /** How far the leaves have turned toward each species' autumn color, each card turning at its own moment. */
  autumn: number;
  /** Snow depth on the up-facing bark, in centimeters (5 covers it); 0 or more. */
  snow: number
}

/** Summer's full trees. */
export const SEASON_NEUTRAL: Readonly<TreeSeasonState> = Object.freeze({ leaf: 1, bloom: 0, fresh: 0, autumn: 0, snow: 0 });

/** The hemisphere a date's season is read in. */
export type Hemisphere = 'north' | 'south';
/** A season's name, as `seasonName` gives it. */
export type SeasonName = 'winter' | 'spring' | 'summer' | 'autumn';

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Hermite smoothstep: 0 at or below a, 1 at or above b. */
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/** The day of a 365-day year (1 = 1 January, 29 February counted as 28 February) of a date: a `Date` (its UTC day) or
 *  a 'YYYY-MM-DD' string. Throws on anything else (no guessed date). */
export function dayOfYear(date: Date | string): number {
  let m: number, d: number;
  if (date instanceof Date) {
    if (Number.isNaN(date.getTime())) throw new RangeError('maplibre-trees: invalid date');
    m = date.getUTCMonth() + 1; d = date.getUTCDate();
  } else {
    const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
    if (!r) throw new RangeError(`maplibre-trees: not a YYYY-MM-DD date: ${date}`);
    m = Number(r[2]); d = Number(r[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) throw new RangeError(`maplibre-trees: not a date: ${date}`);
  }
  if (m === 2 && d === 29) d = 28;
  return MONTH_START[m - 1] + d;
}

/** The hemisphere of a latitude (the equator counts as north). */
export const hemisphereOf = (lat: number): Hemisphere => (lat < 0 ? 'south' : 'north');

// The northern year's turning points (day of a 365-day year)
const D = { apr1: 91, apr15: 105, apr22: 112, may15: 135, jun15: 166, oct3: 276, oct25: 298, nov1: 305, nov25: 329 };

/** The trees' state on a day of the northern year (1..365). `bloomPeak` scales the blossoms (0 = none). */
export function seasonOnDay(day: number, bloomPeak = 0.6): TreeSeasonState {
  const x = ((((day - 1) % 365) + 365) % 365) + 1;
  const leafOut = smooth(D.apr1, D.may15, x), drop = smooth(D.oct25, D.nov25, x);
  return {
    leaf: x < 200 ? leafOut : 1 - drop,
    bloom: Math.max(0, bloomPeak * (smooth(D.apr1, D.apr15, x) - smooth(D.apr22, D.may15, x))),
    fresh: smooth(D.apr1, D.apr15, x) * (1 - smooth(D.may15, D.jun15, x)),
    autumn: x < 200 ? 0 : smooth(D.oct3, D.nov1, x),
    snow: 0,
  };
}

/** The trees' state on a date in a hemisphere (the southern year runs half a year later). Pure. */
export function seasonAt(date: Date | string, hemisphere: Hemisphere = 'north', bloomPeak = 0.6): TreeSeasonState {
  const d = dayOfYear(date);
  return seasonOnDay(hemisphere === 'south' ? d + 182 : d, bloomPeak);
}

/** The season's name on a date and in a hemisphere (spring 1 April to 14 May, summer 15 May to 2 October, autumn 3
 *  October to 24 November, winter the rest, in the north; half a year later in the south). */
export function seasonName(date: Date | string, hemisphere: Hemisphere = 'north'): SeasonName {
  let x = dayOfYear(date);
  if (hemisphere === 'south') x = ((x + 182 - 1) % 365) + 1;
  if (x >= D.apr1 && x < D.may15) return 'spring';
  if (x >= D.may15 && x < D.oct3) return 'summer';
  if (x >= D.oct3 && x < D.nov25) return 'autumn';
  return 'winter';
}

/** Two states mixed, w 0..1. */
export function mixSeason(a: TreeSeasonState, b: TreeSeasonState, w: number): TreeSeasonState {
  const k = clamp01(w), f = (p: number, q: number) => p + (q - p) * k;
  return { leaf: f(a.leaf, b.leaf), bloom: f(a.bloom, b.bloom), fresh: f(a.fresh, b.fresh), autumn: f(a.autumn, b.autumn), snow: f(a.snow, b.snow) };
}

/** A state checked: every number finite, the shares clamped to 0..1, snow at least 0. */
export function checkSeason(s: Partial<TreeSeasonState>): TreeSeasonState {
  const v = { ...SEASON_NEUTRAL, ...s };
  for (const k of Object.keys(SEASON_NEUTRAL) as (keyof TreeSeasonState)[]) if (!Number.isFinite(v[k])) throw new TypeError(`maplibre-trees: season ${k} must be a number`);
  return { leaf: clamp01(v.leaf), bloom: clamp01(v.bloom), fresh: clamp01(v.fresh), autumn: clamp01(v.autumn), snow: Math.max(0, v.snow) };
}
