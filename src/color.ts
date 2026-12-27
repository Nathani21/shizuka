/** A colour as red, green and blue, each 0–255. */
export type Rgb = readonly [number, number, number];

const HEX_COLOUR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/**
 * Reads a `#rrggbb` colour.
 *
 * Throws a RangeError for anything else, because palettes are written in the
 * code; colours typed by visitors will need a validating parser that returns
 * an error instead.
 */
export function hexToRgb(hex: string): Rgb {
  const match = HEX_COLOUR.exec(hex);
  if (!match) throw new RangeError(`Expected a #rrggbb colour, got "${hex}"`);
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

/** Blends from `a` (t = 0) to `b` (t = 1), with t clamped to that range. */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

/** Reads a `#rrggbb` colour from outside the code (saved data), or null if it isn't one. */
export function parseHex(value: unknown): string | null {
  return typeof value === 'string' && HEX_COLOUR.test(value) ? value.toLowerCase() : null;
}

/** Writes a colour as `#rrggbb`, the form colour pickers use. */
export function rgbToHex(colour: Rgb): string {
  return `#${colour.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
