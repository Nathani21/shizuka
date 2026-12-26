import type { Random } from './random';

export interface Point {
  x: number;
  y: number;
}

/** The pond's size in game pixels. */
export interface Bounds {
  width: number;
  height: number;
}

export interface Koi {
  /** Body points from head (index 0) to tail, in game pixels. */
  readonly body: Point[];
  /** Direction the koi is facing, in radians (0 = right, π/2 = down). */
  heading: number;
  /** Current speed in game pixels per second. */
  speed: number;
  /** Speed this koi settles back to. */
  cruiseSpeed: number;
  /** Its own slowly wandering turn, in radians per second. */
  wander: number;
  /** Where it is in its tail beat, in radians. */
  swimPhase: number;
  /** Body scale; 1 is an average koi. */
  size: number;
}

/** Points in each koi's body. */
export const KOI_POINTS = 10;
/** Gap between body points for a koi of size 1, in game pixels. */
export const POINT_SPACING = 2.8;
/** Fastest a koi can turn, in radians per second. */
export const MAX_TURN_RATE = 1.6;
/** How close to the edge a koi starts turning back, in game pixels. */
export const EDGE_MARGIN = 24;
/** How close another koi can come before this one steers away, in game pixels. */
export const PERSONAL_SPACE = 16;

/** Fastest a koi can turn while chasing food, in radians per second. */
export const CHASE_TURN_RATE = 3;

const MAX_WANDER = 0.8;
const WIGGLE = 0.18;
const TWO_PI = Math.PI * 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Shortest signed turn from angle `from` to angle `to`, between -π and π. */
export function angleDifference(from: number, to: number): number {
  let d = (to - from) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  return d;
}

/** Edge margin that still leaves room to swim in a small pond. */
function marginFor(bounds: Bounds): number {
  return Math.min(EDGE_MARGIN, bounds.width / 3, bounds.height / 3);
}

/**
 * Pulls each body point after the head to sit exactly `spacing` behind the one
 * before it, so the body trails the head and bends when it turns.
 */
export function followBody(body: Point[], spacing: number): void {
  for (let i = 1; i < body.length; i++) {
    const ahead = body[i - 1];
    const point = body[i];
    const dx = point.x - ahead.x;
    const dy = point.y - ahead.y;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) {
      // Two points on top of each other: put this one straight behind.
      point.x = ahead.x - spacing;
      point.y = ahead.y;
    } else {
      point.x = ahead.x + (dx / distance) * spacing;
      point.y = ahead.y + (dy / distance) * spacing;
    }
  }
}

/** How far to move a span (min to max) so it fits inside 0 to size; 0 if it already fits. */
function shiftInto(min: number, max: number, size: number): number {
  if (max - min >= size || min < 0) return -min;
  if (max > size) return size - max;
  return 0;
}

/**
 * Moves a koi that sits partly outside the pond (after the window shrinks)
 * back inside, keeping its shape. Koi that already fit are left alone.
 */
export function fitKoiInside(koi: Koi, bounds: Bounds): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of koi.body) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const dx = shiftInto(minX, maxX, bounds.width);
  const dy = shiftInto(minY, maxY, bounds.height);
  if (dx === 0 && dy === 0) return;
  for (const p of koi.body) {
    p.x += dx;
    p.y += dy;
  }
}

/** Makes a koi at a random place inside the pond, facing a random way. */
export function createKoi(random: Random, bounds: Bounds): Koi {
  const size = 0.85 + random() * 0.3;
  const margin = marginFor(bounds);
  const x = margin + random() * Math.max(0, bounds.width - margin * 2);
  const y = margin + random() * Math.max(0, bounds.height - margin * 2);
  const heading = random() * TWO_PI;
  const cruiseSpeed = 8 + random() * 6;
  const spacing = POINT_SPACING * size;

  const body: Point[] = [];
  for (let i = 0; i < KOI_POINTS; i++) {
    body.push({ x: x - Math.cos(heading) * spacing * i, y: y - Math.sin(heading) * spacing * i });
  }

  return { body, heading, speed: cruiseSpeed, cruiseSpeed, wander: 0, swimPhase: random() * TWO_PI, size };
}

/**
 * Moves one koi forward by `seconds`: it wanders, turns back from the edges,
 * steers away from koi that come too close, and its body follows its head.
 * With `food` (a point inside the pond) it chases that instead of wandering.
 * Changes `koi` in place, so nothing is allocated per frame.
 */
export function steerKoi(
  koi: Koi,
  school: readonly Koi[],
  bounds: Bounds,
  random: Random,
  seconds: number,
  food: Point | null = null,
): void {
  if (!(seconds > 0)) return;
  const head = koi.body[0];

  // Wander: the turn drifts at random and slowly relaxes back to straight.
  koi.wander += (random() - 0.5) * 3 * seconds;
  koi.wander *= Math.max(0, 1 - 0.3 * seconds);
  koi.wander = clamp(koi.wander, -MAX_WANDER, MAX_WANDER);
  let turnRate = koi.wander;
  let targetSpeed = koi.cruiseSpeed;

  // Food: turn hard toward it at up to double speed, but slow down while it is
  // off to the side, or the koi would circle round it and never arrive.
  if (food) {
    const turn = angleDifference(koi.heading, Math.atan2(food.y - head.y, food.x - head.x));
    turnRate = turn * 5;
    targetSpeed = koi.cruiseSpeed * 2 * Math.max(0.3, Math.cos(turn));
  }

  // Edges: the closer to an edge, the harder it turns toward the middle.
  const margin = marginFor(bounds);
  const closeness = Math.max(
    0,
    (margin - head.x) / margin,
    (head.x - (bounds.width - margin)) / margin,
    (margin - head.y) / margin,
    (head.y - (bounds.height - margin)) / margin,
  );
  if (closeness > 0 && !food) {
    const towardMiddle = Math.atan2(bounds.height / 2 - head.y, bounds.width / 2 - head.x);
    turnRate += angleDifference(koi.heading, towardMiddle) * Math.min(closeness, 1.5) * 2;
  }

  // Personal space: turn away from koi that are too close, and hurry a little.
  for (const other of school) {
    if (other === koi) continue;
    const dx = head.x - other.body[0].x;
    const dy = head.y - other.body[0].y;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared > 0 && distanceSquared < PERSONAL_SPACE * PERSONAL_SPACE) {
      const push = 1 - Math.sqrt(distanceSquared) / PERSONAL_SPACE;
      turnRate += angleDifference(koi.heading, Math.atan2(dy, dx)) * push * (food ? 0.5 : 1.5);
      koi.speed += push * 6 * seconds;
    }
  }

  const maxTurn = food ? CHASE_TURN_RATE : MAX_TURN_RATE;
  turnRate = clamp(turnRate, -maxTurn, maxTurn);
  koi.heading = (koi.heading + turnRate * seconds) % TWO_PI;
  koi.speed += (targetSpeed - koi.speed) * Math.min(1, seconds * (food ? 4 : 1));
  koi.speed = clamp(koi.speed, 0, koi.cruiseSpeed * 2);

  // The tail beat swings the head a little from side to side as it swims.
  koi.swimPhase = (koi.swimPhase + seconds * (2 + koi.speed * 0.25)) % TWO_PI;
  const direction = koi.heading + Math.sin(koi.swimPhase) * WIGGLE;
  head.x = clamp(head.x + Math.cos(direction) * koi.speed * seconds, 0, bounds.width);
  head.y = clamp(head.y + Math.sin(direction) * koi.speed * seconds, 0, bounds.height);

  followBody(koi.body, POINT_SPACING * koi.size);
}

/**
 * Startles a koi: it turns to face directly away from `from` and darts off at
 * twice its cruising speed, then slows back down on its own as it swims.
 * A koi exactly at `from` picks a random direction.
 */
export function scatterKoi(koi: Koi, from: Point, random: Random): void {
  const head = koi.body[0];
  const dx = head.x - from.x;
  const dy = head.y - from.y;
  koi.heading = dx === 0 && dy === 0 ? random() * TWO_PI : Math.atan2(dy, dx);
  koi.wander = 0;
  koi.speed = koi.cruiseSpeed * 2;
}
