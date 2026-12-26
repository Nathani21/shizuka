import type { Bounds, Koi, Point } from './koi';
import type { Random } from './random';

/** One pellet of food floating on the water. */
export interface Pellet extends Point {
  /** Seconds since it was dropped. */
  age: number;
}

/** Pellets dropped by one tap. */
export const PELLETS_PER_DROP = 4;
/** Most pellets on the water at once; new food replaces the oldest. */
export const MAX_PELLETS = 40;
/** How long an uneaten pellet floats, in seconds. */
export const PELLET_SECONDS = 20;
/** How far away a koi notices food, in game pixels. */
export const SMELL_DISTANCE = 120;
/** How close a koi's head must be to eat a pellet, in game pixels. */
export const BITE_DISTANCE = 3;

/** How far pellets land from the tap, and the gap kept from the pond's edge. */
const SPREAD = 6;
const EDGE_GAP = 2;

/** Keeps a position on the pond, a little in from the edge where there's room for that. */
function inside(value: number, size: number): number {
  const last = Math.max(0, size - 1);
  const gap = Math.min(EDGE_GAP, last / 2);
  return Math.min(last - gap, Math.max(gap, value));
}

/** Drops a few pellets around a point, always inside the pond. */
export function dropFood(food: Pellet[], at: Point, bounds: Bounds, random: Random): void {
  for (let n = 0; n < PELLETS_PER_DROP; n++) {
    const angle = random() * Math.PI * 2;
    const distance = random() * SPREAD;
    food.push({
      x: inside(at.x + Math.cos(angle) * distance, bounds.width),
      y: inside(at.y + Math.sin(angle) * distance, bounds.height),
      age: 0,
    });
  }
  if (food.length > MAX_PELLETS) food.splice(0, food.length - MAX_PELLETS);
}

/** The closest pellet a koi at `from` can smell, or null. */
export function nearestPellet(food: readonly Pellet[], from: Point): Pellet | null {
  let best: Pellet | null = null;
  let bestDistance = SMELL_DISTANCE;
  for (const pellet of food) {
    const distance = Math.hypot(pellet.x - from.x, pellet.y - from.y);
    if (distance < bestDistance) {
      best = pellet;
      bestDistance = distance;
    }
  }
  return best;
}

/** Ages the pellets, then removes the ones that sank or that a koi reached. */
export function stepFood(food: Pellet[], school: readonly Koi[], seconds: number): void {
  if (!(seconds > 0)) return;
  for (let i = food.length - 1; i >= 0; i--) {
    const pellet = food[i];
    pellet.age += seconds;
    let gone = pellet.age >= PELLET_SECONDS;
    for (let k = 0; k < school.length && !gone; k++) {
      const head = school[k].body[0];
      gone = Math.hypot(head.x - pellet.x, head.y - pellet.y) <= BITE_DISTANCE;
    }
    if (gone) food.splice(i, 1);
  }
}

/** Moves pellets left outside a smaller pond (after a resize) back inside it. */
export function fitFoodInside(food: Pellet[], bounds: Bounds): void {
  for (const pellet of food) {
    pellet.x = inside(pellet.x, bounds.width);
    pellet.y = inside(pellet.y, bounds.height);
  }
}
