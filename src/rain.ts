import type { Bounds } from './koi';
import { MAX_STEP_SECONDS } from './loop';
import type { Random } from './random';

/** How long a ripple spreads before it is gone, in seconds. */
export const RIPPLE_SECONDS = 0.9;
/** Drops per second for every 1,000 game pixels of pond, so rain is as heavy on any screen. */
export const DROPS_PER_1000_PIXELS = 0.8;
/** How far the smallest and largest ripples spread, in game pixels. */
export const MIN_RIPPLE_RADIUS = 3;
export const MAX_RIPPLE_RADIUS = 7;

/** Every ripple on the water, in arrays reused between frames so rain never allocates per frame. */
export interface Rain {
  /** How many ripples are live; only entries below this count. */
  count: number;
  /** Part of a drop carried over to the next frame. */
  pending: number;
  x: Float32Array;
  y: Float32Array;
  /** Seconds since each drop landed. */
  age: Float32Array;
  /** How far each ripple will spread, in game pixels. */
  reach: Float32Array;
}

function dropsPerSecond(bounds: Bounds): number {
  return ((bounds.width * bounds.height) / 1000) * DROPS_PER_1000_PIXELS;
}

/**
 * Room for every ripple a pond this size can have at once: the drops of one
 * ripple's lifetime, plus two of the longest frames, since drops arrive a
 * whole frame at a time.
 */
export function rippleCapacity(bounds: Bounds): number {
  return Math.ceil(dropsPerSecond(bounds) * (RIPPLE_SECONDS + 2 * MAX_STEP_SECONDS)) + 1;
}

export function createRain(bounds: Bounds): Rain {
  const room = rippleCapacity(bounds);
  return {
    count: 0,
    pending: 0,
    x: new Float32Array(room),
    y: new Float32Array(room),
    age: new Float32Array(room),
    reach: new Float32Array(room),
  };
}

function grown(old: Float32Array, room: number): Float32Array {
  const bigger = new Float32Array(room);
  bigger.set(old);
  return bigger;
}

/**
 * Makes room for a bigger pond, keeping the ripples already there. Call it
 * when the pond changes size, not every frame. Never shrinks.
 */
export function fitRain(rain: Rain, bounds: Bounds): void {
  const room = rippleCapacity(bounds);
  if (room <= rain.x.length) return;
  rain.x = grown(rain.x, room);
  rain.y = grown(rain.y, room);
  rain.age = grown(rain.age, room);
  rain.reach = grown(rain.reach, room);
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

  rain.pending += dropsPerSecond(bounds) * seconds;
  const drops = Math.floor(rain.pending);
  rain.pending -= drops;
  for (let n = 0; n < drops && rain.count < rain.x.length; n++) {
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
