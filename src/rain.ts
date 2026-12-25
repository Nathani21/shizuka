import type { Bounds } from './koi';
import type { Random } from './random';

/** Most ripples the pond holds at once; drops past this are skipped. */
export const MAX_RIPPLES = 256;
/** How long a ripple spreads before it is gone, in seconds. */
export const RIPPLE_SECONDS = 0.9;
/** Drops per second for every 1,000 game pixels of pond, so rain is as heavy on any screen. */
export const DROPS_PER_1000_PIXELS = 0.8;
/** How far the smallest and largest ripples spread, in game pixels. */
export const MIN_RIPPLE_RADIUS = 3;
export const MAX_RIPPLE_RADIUS = 7;

/** Every ripple on the water, in fixed arrays so rain never allocates per frame. */
export interface Rain {
  /** How many ripples are live; only entries below this count. */
  count: number;
  /** Part of a drop carried over to the next frame. */
  pending: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Seconds since each drop landed. */
  readonly age: Float32Array;
  /** How far each ripple will spread, in game pixels. */
  readonly reach: Float32Array;
}

export function createRain(): Rain {
  return {
    count: 0,
    pending: 0,
    x: new Float32Array(MAX_RIPPLES),
    y: new Float32Array(MAX_RIPPLES),
    age: new Float32Array(MAX_RIPPLES),
    reach: new Float32Array(MAX_RIPPLES),
  };
}

/** Removes every ripple at once. */
export function clearRain(rain: Rain): void {
  rain.count = 0;
  rain.pending = 0;
}

/**
 * Spreads the ripples by `seconds`, drops the finished ones and, while it is
 * `raining`, adds new ones at random places. Once the rain stops, the last
 * ripples finish spreading. Changes `rain` in place.
 */
export function stepRain(rain: Rain, bounds: Bounds, random: Random, seconds: number, raining: boolean): void {
  if (!(seconds > 0)) return;

  for (let i = 0; i < rain.count; ) {
    rain.age[i] += seconds;
    if (rain.age[i] < RIPPLE_SECONDS) {
      i++;
      continue;
    }
    // Finished: the last ripple takes its place, and is checked next.
    const last = --rain.count;
    rain.x[i] = rain.x[last];
    rain.y[i] = rain.y[last];
    rain.age[i] = rain.age[last];
    rain.reach[i] = rain.reach[last];
  }

  if (!raining) {
    rain.pending = 0;
    return;
  }

  rain.pending += ((bounds.width * bounds.height) / 1000) * DROPS_PER_1000_PIXELS * seconds;
  const drops = Math.floor(rain.pending);
  rain.pending -= drops;
  for (let n = 0; n < drops && rain.count < MAX_RIPPLES; n++) {
    const i = rain.count++;
    rain.x[i] = random() * bounds.width;
    rain.y[i] = random() * bounds.height;
    rain.age[i] = 0;
    rain.reach[i] = MIN_RIPPLE_RADIUS + random() * (MAX_RIPPLE_RADIUS - MIN_RIPPLE_RADIUS);
  }
}

/**
 * Fills the pond with ripples of every age, as if it had been raining for a
 * while. Gives a still picture of rain to visitors who ask for less motion.
 */
export function settleRain(rain: Rain, bounds: Bounds, random: Random): void {
  clearRain(rain);
  const step = 1 / 30;
  for (let t = 0; t < RIPPLE_SECONDS; t += step) stepRain(rain, bounds, random, step, true);
}
