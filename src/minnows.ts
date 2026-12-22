import type { Bounds, Koi } from './koi';
import type { Random } from './random';

/** A small fish that swims in a school (a boid). */
export interface Minnow {
  x: number;
  y: number;
  /** Velocity in game pixels per second. */
  vx: number;
  vy: number;
  /** Which school it belongs to; it only lines up with its own school. */
  school: number;
}

/** Slowest and fastest a minnow swims, in game pixels per second. */
export const MIN_SPEED = 6;
export const MAX_SPEED = 22;
/** Minnows closer than this push apart, in game pixels. */
export const SPACING = 4;
/** How far a minnow can see its schoolmates, in game pixels. */
export const VIEW = 14;
/** Minnows dart away from a koi's head closer than this, in game pixels. */
export const FLEE_DISTANCE = 16;
/** How close to the edge a minnow starts turning back, in game pixels. */
export const EDGE_MARGIN = 16;

const SEPARATION = 60;
const ALIGNMENT = 1.2;
const COHESION = 0.8;
const EDGE_PUSH = 4;
const FLEE_PUSH = 160;
const JITTER = 30;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Largest x and y a minnow's head can have and still be drawn: the last pixel
 * column and row. (A head at exactly `width` would land one pixel off screen.)
 */
function lastColumn(bounds: Bounds): number {
  return Math.max(0, bounds.width - 1);
}

function lastRow(bounds: Bounds): number {
  return Math.max(0, bounds.height - 1);
}

/**
 * New velocities are worked out here for every fish before any are applied,
 * so each fish steers from the same picture of the pond. Reused between
 * frames; only grows when there are more fish than before.
 */
let nextVx = new Float64Array(0);
let nextVy = new Float64Array(0);

/** Makes `schools` schools of `perSchool` minnows, each school bunched around its own spot. */
export function createMinnows(random: Random, bounds: Bounds, schools = 3, perSchool = 8): Minnow[] {
  const fish: Minnow[] = [];
  const maxX = lastColumn(bounds);
  const maxY = lastRow(bounds);
  const margin = Math.min(EDGE_MARGIN * 2, bounds.width / 3, bounds.height / 3);
  for (let s = 0; s < schools; s++) {
    const cx = margin + random() * Math.max(0, bounds.width - margin * 2);
    const cy = margin + random() * Math.max(0, bounds.height - margin * 2);
    const heading = random() * Math.PI * 2;
    const speed = (MIN_SPEED + MAX_SPEED) / 2;
    for (let n = 0; n < perSchool; n++) {
      const angle = random() * Math.PI * 2;
      const distance = random() * 8;
      fish.push({
        x: clamp(cx + Math.cos(angle) * distance, 0, maxX),
        y: clamp(cy + Math.sin(angle) * distance, 0, maxY),
        vx: Math.cos(heading) * speed,
        vy: Math.sin(heading) * speed,
        school: s,
      });
    }
  }
  return fish;
}

/**
 * Moves every minnow forward by `seconds`. Each one keeps its distance from
 * any fish, lines up with and gathers toward its own school, turns back from
 * the edges and darts away from koi. Changes the minnows in place, so nothing
 * is allocated per frame.
 */
export function stepMinnows(
  fish: Minnow[],
  koi: readonly Koi[],
  bounds: Bounds,
  random: Random,
  seconds: number,
): void {
  if (!(seconds > 0)) return;
  const margin = Math.min(EDGE_MARGIN, bounds.width / 3, bounds.height / 3);
  const maxX = lastColumn(bounds);
  const maxY = lastRow(bounds);
  if (nextVx.length < fish.length) {
    nextVx = new Float64Array(fish.length);
    nextVy = new Float64Array(fish.length);
  }

  for (let index = 0; index < fish.length; index++) {
    const f = fish[index];
    let ax = 0;
    let ay = 0;
    let alignX = 0;
    let alignY = 0;
    let centreX = 0;
    let centreY = 0;
    let mates = 0;

    for (const other of fish) {
      if (other === f) continue;
      const dx = other.x - f.x;
      const dy = other.y - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < SPACING * SPACING) {
        if (d2 === 0) {
          // Exactly on top of each other: nudge apart in a random direction.
          const a = random() * Math.PI * 2;
          ax += Math.cos(a) * SEPARATION;
          ay += Math.sin(a) * SEPARATION;
        } else {
          const push = (SPACING - Math.sqrt(d2)) / SPACING;
          ax -= (dx / Math.sqrt(d2)) * push * SEPARATION;
          ay -= (dy / Math.sqrt(d2)) * push * SEPARATION;
        }
      }
      if (other.school === f.school && d2 < VIEW * VIEW) {
        alignX += other.vx;
        alignY += other.vy;
        centreX += other.x;
        centreY += other.y;
        mates++;
      }
    }

    if (mates > 0) {
      ax += (alignX / mates - f.vx) * ALIGNMENT;
      ay += (alignY / mates - f.vy) * ALIGNMENT;
      ax += (centreX / mates - f.x) * COHESION;
      ay += (centreY / mates - f.y) * COHESION;
    }

    if (f.x < margin) ax += (margin - f.x) * EDGE_PUSH;
    if (f.x > bounds.width - margin) ax -= (f.x - (bounds.width - margin)) * EDGE_PUSH;
    if (f.y < margin) ay += (margin - f.y) * EDGE_PUSH;
    if (f.y > bounds.height - margin) ay -= (f.y - (bounds.height - margin)) * EDGE_PUSH;

    for (const k of koi) {
      const dx = f.x - k.body[0].x;
      const dy = f.y - k.body[0].y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < FLEE_DISTANCE) {
        const push = (1 - d / FLEE_DISTANCE) * FLEE_PUSH;
        ax += (dx / d) * push;
        ay += (dy / d) * push;
      }
    }

    ax += (random() - 0.5) * JITTER;
    ay += (random() - 0.5) * JITTER;

    // Staged, not applied yet: later fish still see this one's old velocity.
    let vx = f.vx + ax * seconds;
    let vy = f.vy + ay * seconds;
    const speed = Math.hypot(vx, vy);
    if (speed === 0) {
      vx = MIN_SPEED;
      vy = 0;
    } else {
      const limited = clamp(speed, MIN_SPEED, MAX_SPEED);
      vx = (vx / speed) * limited;
      vy = (vy / speed) * limited;
    }
    nextVx[index] = vx;
    nextVy[index] = vy;
  }

  // Every fish has steered from the same picture of the pond; now they all move.
  for (let index = 0; index < fish.length; index++) {
    const f = fish[index];
    f.vx = nextVx[index];
    f.vy = nextVy[index];
    f.x = clamp(f.x + f.vx * seconds, 0, maxX);
    f.y = clamp(f.y + f.vy * seconds, 0, maxY);
  }
}

/** Puts minnows left outside a smaller pond (after a resize) back on its last visible pixels. */
export function fitMinnowsInside(fish: Minnow[], bounds: Bounds): void {
  const maxX = lastColumn(bounds);
  const maxY = lastRow(bounds);
  for (const f of fish) {
    f.x = clamp(f.x, 0, maxX);
    f.y = clamp(f.y, 0, maxY);
  }
}

/**
 * Startles every minnow: each one swims straight away from `from` at top
 * speed. A minnow exactly at `from` picks a random direction.
 */
export function scatterMinnows(fish: Minnow[], from: { x: number; y: number }, random: Random): void {
  for (const f of fish) {
    let dx = f.x - from.x;
    let dy = f.y - from.y;
    if (dx === 0 && dy === 0) {
      const angle = random() * Math.PI * 2;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
    }
    const distance = Math.hypot(dx, dy);
    f.vx = (dx / distance) * MAX_SPEED;
    f.vy = (dy / distance) * MAX_SPEED;
  }
}
