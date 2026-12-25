import { hexToRgb, mixRgb, type Rgb } from './color';
import type { WaterLight, WaterPalette } from './water';

/** The weather presets, in the order the menu and the W key go through them. */
export const WEATHERS = ['sunny', 'overcast', 'deep-clear', 'mist', 'sunset', 'moonlight'] as const;
export type Weather = (typeof WEATHERS)[number];

/** Names shown in the menu. A Record, so a new preset without a name fails the build. */
export const WEATHER_NAMES: Record<Weather, string> = {
  sunny: 'Sunny',
  overcast: 'Overcast',
  'deep-clear': 'Deep clear',
  mist: 'Mist',
  sunset: 'Sunset',
  moonlight: 'Moonlight',
};

/**
 * A colour wash over the whole finished picture: each channel is multiplied
 * by `multiply / 255`, then blended `amount` of the way toward `haze`.
 */
export interface Grade {
  multiply: Rgb;
  haze: Rgb;
  /** 0 is no haze, 1 is all haze. */
  amount: number;
}

/** Everything a weather changes. */
export interface WeatherLook {
  water: WaterPalette;
  light: WaterLight;
  grade: Grade;
}

const WHITE: Rgb = [255, 255, 255];
const NO_HAZE: Rgb = [0, 0, 0];

/** How each weather looks. A Record, so a new preset without a look fails the build. */
export const WEATHER_LOOKS: Record<Weather, WeatherLook> = {
  sunny: {
    water: { deep: hexToRgb('#123f31'), shallow: hexToRgb('#2e9a6e'), light: hexToRgb('#9ff0c6') },
    light: { caustics: 1, band: 1 },
    grade: { multiply: WHITE, haze: NO_HAZE, amount: 0 },
  },
  overcast: {
    water: { deep: hexToRgb('#1f3d36'), shallow: hexToRgb('#3c7465'), light: hexToRgb('#7da898') },
    light: { caustics: 0.3, band: 0.2 },
    grade: { multiply: [222, 230, 232], haze: hexToRgb('#9aa8a6'), amount: 0.08 },
  },
  'deep-clear': {
    water: { deep: hexToRgb('#0a3438'), shallow: hexToRgb('#1d877f'), light: hexToRgb('#8ff0e0') },
    light: { caustics: 1.2, band: 0.6 },
    grade: { multiply: [238, 250, 255], haze: NO_HAZE, amount: 0 },
  },
  mist: {
    water: { deep: hexToRgb('#3a5a53'), shallow: hexToRgb('#6b9286'), light: hexToRgb('#b6cfc6') },
    light: { caustics: 0.25, band: 0.3 },
    grade: { multiply: WHITE, haze: hexToRgb('#d3dfdb'), amount: 0.35 },
  },
  sunset: {
    water: { deep: hexToRgb('#2f3138'), shallow: hexToRgb('#8f6a58'), light: hexToRgb('#ffc58a') },
    light: { caustics: 0.8, band: 1 },
    grade: { multiply: [255, 218, 186], haze: hexToRgb('#ff9a6a'), amount: 0.08 },
  },
  moonlight: {
    water: { deep: hexToRgb('#08182a'), shallow: hexToRgb('#1a3f5c'), light: hexToRgb('#86b4dc') },
    light: { caustics: 0.6, band: 0.5 },
    grade: { multiply: [150, 168, 210], haze: hexToRgb('#0a1830'), amount: 0.1 },
  },
};

/** The preset after `weather`, wrapping round to the first. */
export function nextWeather(weather: Weather): Weather {
  return WEATHERS[(WEATHERS.indexOf(weather) + 1) % WEATHERS.length];
}

/** Narrows a string (from the menu) to a preset, or null if it isn't one. */
export function parseWeather(value: string): Weather | null {
  return (WEATHERS as readonly string[]).includes(value) ? (value as Weather) : null;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** A look `t` of the way from `a` (t = 0) to `b` (t = 1), with t clamped to that range. */
export function blendLooks(a: WeatherLook, b: WeatherLook, t: number): WeatherLook {
  const k = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  return {
    water: {
      deep: mixRgb(a.water.deep, b.water.deep, k),
      shallow: mixRgb(a.water.shallow, b.water.shallow, k),
      light: mixRgb(a.water.light, b.water.light, k),
    },
    light: {
      caustics: lerp(a.light.caustics, b.light.caustics, k),
      band: lerp(a.light.band, b.light.band, k),
    },
    grade: {
      multiply: mixRgb(a.grade.multiply, b.grade.multiply, k),
      haze: mixRgb(a.grade.haze, b.grade.haze, k),
      amount: lerp(a.grade.amount, b.grade.amount, k),
    },
  };
}

/** How far through a change of weather we are, from 0 to 1. Instant if `durationMs` is 0. */
export function transitionProgress(startMs: number, nowMs: number, durationMs: number): number {
  if (!(durationMs > 0)) return 1;
  const t = (nowMs - startMs) / durationMs;
  if (!Number.isFinite(t)) return 1;
  return Math.min(1, Math.max(0, t));
}

/**
 * A lookup table for a grade: 256 entries for red, then green, then blue.
 * Grading a pixel is then three lookups instead of arithmetic per channel.
 */
export function buildGrade(grade: Grade): Uint8Array {
  const lut = new Uint8Array(768);
  const amount = Math.min(1, Math.max(0, grade.amount));
  for (let channel = 0; channel < 3; channel++) {
    const m = grade.multiply[channel] / 255;
    const haze = grade.haze[channel];
    for (let v = 0; v < 256; v++) {
      lut[channel * 256 + v] = Math.round(v * m * (1 - amount) + haze * amount);
    }
  }
  return lut;
}

/** True when a grade changes nothing, so it can be skipped. */
export function isIdentityGrade(grade: Grade): boolean {
  return (
    grade.amount <= 0 &&
    grade.multiply[0] === 255 &&
    grade.multiply[1] === 255 &&
    grade.multiply[2] === 255
  );
}

/** Applies a grade's lookup table to every pixel of an RGBA buffer, leaving alpha alone. */
export function applyGrade(out: Uint8ClampedArray, lut: Uint8Array): void {
  if (lut.length !== 768) throw new RangeError(`A grade table has 768 entries, not ${lut.length}`);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = lut[out[i]];
    out[i + 1] = lut[256 + out[i + 1]];
    out[i + 2] = lut[512 + out[i + 2]];
  }
}
