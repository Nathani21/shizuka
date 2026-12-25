import { mixRgb, type Rgb } from './color';

/** How many shades the water uses. Few shades give the banded pixel-art look. */
export const SHADE_LEVELS = 8;

export interface WaterPalette {
  /** Colour in the shaded edges of the pond. */
  deep: Rgb;
  /** Colour in the open middle of the pond. */
  shallow: Rgb;
  /** Colour of the brightest light patterns. */
  light: Rgb;
}

/** Share of the shade range spent going from deep to shallow; the rest goes to light. */
const SHALLOW_AT = 0.7;

/**
 * How shaded a pixel is by the pond's edges: 0 in the middle, 1 in the corners.
 * Eased so the middle stays open and the darkness gathers near the edges.
 */
export function edgeShade(x: number, y: number, width: number, height: number): number {
  const u = ((x + 0.5) / width) * 2 - 1;
  const v = ((y + 0.5) / height) * 2 - 1;
  const d = Math.min(1, (u * u + v * v) / 2);
  return d * d * (3 - 2 * d);
}

/**
 * Moving light lines on the pond floor (caustics): 1 on a line, 0 away from it.
 * Works in game pixels, so the pattern keeps its size on every screen.
 */
export function caustic(x: number, y: number, seconds: number): number {
  const a = Math.sin(x * 0.11 + Math.sin(y * 0.07 + seconds * 0.6) * 2);
  const b = Math.sin(y * 0.13 + Math.sin(x * 0.05 - seconds * 0.5) * 2);
  const c = Math.sin((x + y) * 0.06 + seconds * 0.4);
  const n = Math.abs(a + b + c) / 3;
  return n < 0.09 ? 1 - n / 0.09 : 0;
}

/**
 * A wide, slow diagonal band of sunlight across the pond: 1 at its centre,
 * fading to 0 at its edges. It drifts back and forth over about two minutes.
 */
export function lightBand(x: number, y: number, seconds: number, width: number, height: number): number {
  const along = (x / width) * 0.7 + (y / height) * 0.3;
  const centre = 0.4 + 0.15 * Math.sin(seconds * 0.05);
  const t = Math.max(0, 1 - Math.abs(along - centre) / 0.25);
  return t * t * (3 - 2 * t);
}

/** Turns a brightness from 0 to 1 into a shade index from 0 to `levels - 1`. */
export function shadeLevel(brightness: number, levels: number = SHADE_LEVELS): number {
  if (!Number.isFinite(brightness) || brightness <= 0) return 0;
  return Math.min(levels - 1, Math.floor(brightness * levels));
}

/** The water's shades, darkest first: deep → shallow → light. */
export function buildShades(palette: WaterPalette, levels: number = SHADE_LEVELS): Rgb[] {
  const shades: Rgb[] = [];
  for (let i = 0; i < levels; i++) {
    const s = levels === 1 ? 0 : i / (levels - 1);
    shades.push(
      s <= SHALLOW_AT
        ? mixRgb(palette.deep, palette.shallow, s / SHALLOW_AT)
        : mixRgb(palette.shallow, palette.light, (s - SHALLOW_AT) / (1 - SHALLOW_AT)),
    );
  }
  return shades;
}

/** How strongly sunlight plays on the water; 1 is a clear sunny day. */
export interface WaterLight {
  /** Strength of the moving light lines. */
  caustics: number;
  /** Strength of the wide diagonal band of sunlight. */
  band: number;
}

export const SUNLIGHT: WaterLight = { caustics: 1, band: 1 };

/**
 * How bright the water is at one pixel, from 0 to 1, before it is banded into shades.
 */
export function waterBrightness(
  x: number,
  y: number,
  seconds: number,
  width: number,
  height: number,
  light: WaterLight = SUNLIGHT,
): number {
  const open = 1 - edgeShade(x, y, width, height);
  const band = lightBand(x, y, seconds, width, height) * light.band;
  // Light lines show less in the shaded edges, as under real trees and leaves.
  const lines = caustic(x, y, seconds) * (0.4 + 0.6 * open) * light.caustics;
  return Math.min(1, open * 0.6 + band * 0.2 + lines * 0.35);
}

/**
 * Paints the water into an RGBA pixel buffer (an ImageData's `data`).
 * Writes into `out` so nothing is allocated per frame.
 */
export function renderWater(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  seconds: number,
  shades: readonly Rgb[],
  light: WaterLight = SUNLIGHT,
): void {
  if (out.length !== width * height * 4) {
    throw new RangeError(`Buffer holds ${out.length} values; ${width}x${height} needs ${width * height * 4}`);
  }
  if (shades.length === 0) throw new RangeError('Need at least one shade');

  let i = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const shade = shades[shadeLevel(waterBrightness(x, y, seconds, width, height, light), shades.length)];
      out[i] = shade[0];
      out[i + 1] = shade[1];
      out[i + 2] = shade[2];
      out[i + 3] = 255;
      i += 4;
    }
  }
}
