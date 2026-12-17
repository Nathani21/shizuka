import type { Rgb } from './color';
import type { KoiColours, Spot } from './families';
import type { Koi } from './koi';

/** Where shadows fall from each koi, in game pixels (light from the top left). */
export const SHADOW_OFFSET = { x: 3, y: 4 } as const;
/** How much of the water's brightness a shadow keeps. */
export const SHADOW_KEEP = 0.62;

/** Half-width of the body at each point from head to tail, for a koi of size 1. */
const BODY_RADII = [2.5, 3.4, 3.8, 3.7, 3.3, 2.9, 2.3, 1.7, 1.25, 0.9];
/** Smallest patch radius; anything smaller could poke a pixel outside the body. */
const MIN_SPOT_RADIUS = 0.75;
const NO_SPOTS: readonly Spot[] = [];
const SIDES = [-1, 1] as const;

/**
 * Fills a circle in a pixel buffer, clipped to its edges. With `colour` it
 * paints RGBA pixels into `out`; without, it sets `mask` bytes to 1.
 * Always includes the pixel under the centre, so tiny circles still show.
 * Written as plain loops so nothing is allocated per call.
 */
function circle(
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  out: Uint8ClampedArray | Uint8Array,
  colour: Rgb | null,
): void {
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  const r2 = radius * radius;
  const centreX = Math.floor(cx);
  const centreY = Math.floor(cy);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2 && !(x === centreX && y === centreY)) continue;
      const p = y * width + x;
      if (colour) {
        const i = p * 4;
        out[i] = colour[0];
        out[i + 1] = colour[1];
        out[i + 2] = colour[2];
        out[i + 3] = 255;
      } else {
        out[p] = 1;
      }
    }
  }
}

/** Paints a filled circle into an RGBA pixel buffer. */
export function fillCircle(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  colour: Rgb,
): void {
  circle(width, height, cx, cy, radius, out, colour);
}

/** Marks a circle in a shadow mask (one byte per pixel). */
export function markCircle(mask: Uint8Array, width: number, height: number, cx: number, cy: number, radius: number): void {
  circle(width, height, cx, cy, radius, mask, null);
}

/**
 * Darkens every marked pixel once, however many shadows overlap there,
 * and clears the mask for the next frame.
 */
export function applyShadow(out: Uint8ClampedArray, mask: Uint8Array, keep: number = SHADOW_KEEP): void {
  if (out.length !== mask.length * 4) {
    throw new RangeError(`Mask has ${mask.length} pixels; the image has ${out.length / 4}`);
  }
  for (let p = 0; p < mask.length; p++) {
    if (mask[p] === 0) continue;
    const i = p * 4;
    out[i] = out[i] * keep;
    out[i + 1] = out[i + 1] * keep;
    out[i + 2] = out[i + 2] * keep;
    mask[p] = 0;
  }
}

/** Half-width of a koi's body at one of its points. */
export function bodyRadius(index: number, size: number): number {
  const i = Math.min(BODY_RADII.length - 1, Math.max(0, index));
  return BODY_RADII[i] * size;
}

/** Marks where a koi's shadow falls. */
export function markKoiShadow(mask: Uint8Array, width: number, height: number, koi: Koi): void {
  for (let i = 0; i < koi.body.length; i++) {
    const p = koi.body[i];
    markCircle(mask, width, height, p.x + SHADOW_OFFSET.x, p.y + SHADOW_OFFSET.y, bodyRadius(i, koi.size));
  }
}

/**
 * Paints one koi: side fins, a split tail, the body over them, then its
 * patches. Each patch sits inside the body circle of its point, so patterns
 * never change the koi's outline.
 */
export function paintKoi(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  koi: Koi,
  colours: KoiColours,
  spots: readonly Spot[] = NO_SPOTS,
): void {
  const body = koi.body;
  const last = body.length - 1;

  // Side fins stick out from the third point, at right angles to the body.
  const finAt = body[Math.min(2, last)];
  const before = body[Math.min(1, last)];
  const angle = Math.atan2(before.y - finAt.y, before.x - finAt.x);
  const reach = bodyRadius(2, koi.size) + 1;
  for (const side of SIDES) {
    const a = angle + (side * Math.PI) / 2;
    fillCircle(out, width, height, finAt.x + Math.cos(a) * reach, finAt.y + Math.sin(a) * reach, 1.3 * koi.size, colours.fins);
  }

  // The tail splits into two lobes behind the last point.
  const tail = body[last];
  const nearTail = body[Math.max(0, last - 1)];
  const back = Math.atan2(tail.y - nearTail.y, tail.x - nearTail.x);
  for (const side of SIDES) {
    const a = back + side * 0.5;
    for (let step = 1; step <= 3; step++) {
      const d = step * 1.2 * koi.size;
      fillCircle(out, width, height, tail.x + Math.cos(a) * d, tail.y + Math.sin(a) * d, 0.9 * koi.size, colours.fins);
    }
  }

  for (let i = last; i >= 0; i--) {
    fillCircle(out, width, height, body[i].x, body[i].y, bodyRadius(i, koi.size), colours.body);
  }

  for (const spot of spots) {
    const i = Math.min(last, Math.max(0, Math.round(spot.at)));
    const centre = body[i];
    // The body's direction here, from the point behind toward the point ahead.
    const ahead = body[Math.max(0, i - 1)];
    const behind = body[Math.min(last, i + 1)];
    const dx = ahead.x - behind.x;
    const dy = ahead.y - behind.y;
    const length = Math.hypot(dx, dy) || 1;

    const bodyR = bodyRadius(i, koi.size);
    const r = Math.min(bodyR, Math.max(MIN_SPOT_RADIUS, bodyR * Math.min(1, Math.max(0, spot.radius))));
    // Slide sideways only as far as keeps the whole patch inside the body circle.
    const slide = Math.min(1, Math.max(-1, spot.side)) * (bodyR - r);
    const x = centre.x + (-dy / length) * slide;
    const y = centre.y + (dx / length) * slide;
    fillCircle(out, width, height, x, y, r, spot.kind === 'accent' ? colours.accent : colours.marking);
  }
}
