import type { Rgb } from './color';
import type { KoiColours, Spot } from './families';
import { PELLET_SECONDS, type Pellet } from './food';
import type { LilyPad, Speck } from './garden';
import { angleDifference, type Koi } from './koi';
import type { Minnow } from './minnows';
import { RIPPLE_SECONDS, type Rain } from './rain';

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

export interface GardenColours {
  /** The two pad greens (a pad's `tone` picks one). */
  pads: readonly [Rgb, Rgb];
  padRim: Rgb;
  /** Sunlit edge on the top left of each pad. */
  padLight: Rgb;
  petal: Rgb;
  petalTip: Rgb;
  flowerCentre: Rgb;
  /** The two duckweed greens (a speck's `tone` picks one). */
  duckweed: readonly [Rgb, Rgb];
}

/** Pads float higher than koi swim, so their shadows fall a little closer. */
export const PAD_SHADOW_OFFSET = { x: 2, y: 3 } as const;
/** Half the angle of the V-shaped slit in each pad, in radians. */
export const SLIT_HALF_ANGLE = 0.32;

/** Marks where a lily pad's shadow falls (on water and on koi under it). */
export function markPadShadow(mask: Uint8Array, width: number, height: number, pad: LilyPad): void {
  markCircle(mask, width, height, pad.x + PAD_SHADOW_OFFSET.x, pad.y + PAD_SHADOW_OFFSET.y, pad.radius);
}

/**
 * Paints a lily pad: a round leaf with a V-shaped slit, a darker rim and a
 * sunlit top-left edge, then its lotus flower if it has one.
 */
export function paintPad(out: Uint8ClampedArray, width: number, height: number, pad: LilyPad, colours: GardenColours): void {
  const r = pad.radius;
  const r2 = r * r;
  const minX = Math.max(0, Math.floor(pad.x - r));
  const maxX = Math.min(width - 1, Math.ceil(pad.x + r));
  const minY = Math.max(0, Math.floor(pad.y - r));
  const maxY = Math.min(height - 1, Math.ceil(pad.y + r));
  const base = colours.pads[pad.tone === 1 ? 1 : 0];

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - pad.x;
      const dy = y + 0.5 - pad.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2);
      // The slit: a wedge cut from the middle out to the edge.
      if (d > 1 && Math.abs(angleDifference(Math.atan2(dy, dx), pad.slit)) < SLIT_HALF_ANGLE) continue;
      const colour = d > r - 1 ? colours.padRim : dx + dy < -r * 0.75 ? colours.padLight : base;
      const i = (y * width + x) * 4;
      out[i] = colour[0];
      out[i + 1] = colour[1];
      out[i + 2] = colour[2];
      out[i + 3] = 255;
    }
  }

  const flower = pad.flower;
  if (!flower) return;
  const fx = pad.x + flower.dx;
  const fy = pad.y + flower.dy;
  for (let k = 0; k < flower.petals; k++) {
    const a = flower.turn + (k * Math.PI * 2) / flower.petals;
    fillCircle(out, width, height, fx + Math.cos(a) * 1.8, fy + Math.sin(a) * 1.8, 1.4, colours.petal);
  }
  for (let k = 0; k < flower.petals; k++) {
    const a = flower.turn + (k * Math.PI * 2) / flower.petals;
    fillCircle(out, width, height, fx + Math.cos(a) * 2.8, fy + Math.sin(a) * 2.8, 0.5, colours.petalTip);
  }
  fillCircle(out, width, height, fx, fy, 0.9, colours.flowerCentre);
}

/** Paints duckweed: single pixels floating on top of everything else. */
export function paintDuckweed(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  specks: readonly Speck[],
  colours: GardenColours,
): void {
  for (const speck of specks) {
    if (speck.x < 0 || speck.x >= width || speck.y < 0 || speck.y >= height) continue;
    const colour = colours.duckweed[speck.tone === 1 ? 1 : 0];
    const i = (speck.y * width + speck.x) * 4;
    out[i] = colour[0];
    out[i + 1] = colour[1];
    out[i + 2] = colour[2];
    out[i + 3] = 255;
  }
}

export interface MinnowColours {
  head: Rgb;
  tail: Rgb;
}

/** Writes one pixel if it's inside the buffer. */
function setPixel(out: Uint8ClampedArray, width: number, height: number, x: number, y: number, colour: Rgb): void {
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  const i = (y * width + x) * 4;
  out[i] = colour[0];
  out[i + 1] = colour[1];
  out[i + 2] = colour[2];
  out[i + 3] = 255;
}

/**
 * Paints the small fish: three pixels each, a head where the fish is and two
 * tail pixels trailing behind it, against the way it swims.
 */
export function paintMinnows(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  fish: readonly Minnow[],
  colours: MinnowColours,
): void {
  for (const f of fish) {
    const speed = Math.hypot(f.vx, f.vy) || 1;
    const bx = -f.vx / speed;
    const by = -f.vy / speed;
    setPixel(out, width, height, Math.floor(f.x + bx * 2), Math.floor(f.y + by * 2), colours.tail);
    setPixel(out, width, height, Math.floor(f.x + bx), Math.floor(f.y + by), colours.head);
    setPixel(out, width, height, Math.floor(f.x), Math.floor(f.y), colours.head);
  }
}

/** How strongly a new ripple shows; it fades to nothing as it spreads. */
export const RIPPLE_STRENGTH = 0.85;

/**
 * Paints rain ripples: rings one pixel wide that fade as they spread, blended
 * over whatever is already there. A drop that just landed is a single pixel.
 */
export function paintRipples(out: Uint8ClampedArray, width: number, height: number, rain: Rain, colour: Rgb): void {
  for (let n = 0; n < rain.count; n++) {
    const progress = rain.age[n] / RIPPLE_SECONDS;
    const strength = RIPPLE_STRENGTH * (1 - progress);
    if (strength <= 0) continue;
    const r = rain.reach[n] * progress;
    // Measured between pixel centres, so every ring is even all the way round.
    const cx = Math.floor(rain.x[n]);
    const cy = Math.floor(rain.y[n]);
    const box = Math.ceil(r + 0.5);
    for (let y = Math.max(0, cy - box); y <= Math.min(height - 1, cy + box); y++) {
      for (let x = Math.max(0, cx - box); x <= Math.min(width - 1, cx + box); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - r) >= 0.5) continue;
        const i = (y * width + x) * 4;
        out[i] += (colour[0] - out[i]) * strength;
        out[i + 1] += (colour[1] - out[i + 1]) * strength;
        out[i + 2] += (colour[2] - out[i + 2]) * strength;
      }
    }
  }
}

export interface FoodColours {
  /** Sunlit top of a pellet. */
  top: Rgb;
  /** Shaded bottom of a pellet. */
  bottom: Rgb;
}

/** How long an uneaten pellet takes to sink out of sight, in seconds. */
const SINK_SECONDS = 2;

/** Paints food pellets: two pixels square, fading at the end as they sink. */
export function paintFood(
  out: Uint8ClampedArray,
  width: number,
  height: number,
  food: readonly Pellet[],
  colours: FoodColours,
): void {
  for (const pellet of food) {
    const strength = Math.min(1, Math.max(0, (PELLET_SECONDS - pellet.age) / SINK_SECONDS));
    const left = Math.floor(pellet.x);
    const top = Math.floor(pellet.y);
    for (let y = Math.max(0, top); y <= Math.min(height - 1, top + 1); y++) {
      const colour = y === top ? colours.top : colours.bottom;
      for (let x = Math.max(0, left); x <= Math.min(width - 1, left + 1); x++) {
        const i = (y * width + x) * 4;
        out[i] += (colour[0] - out[i]) * strength;
        out[i + 1] += (colour[1] - out[i + 1]) * strength;
        out[i + 2] += (colour[2] - out[i + 2]) * strength;
      }
    }
  }
}
