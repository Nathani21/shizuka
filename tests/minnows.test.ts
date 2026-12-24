import { describe, expect, it } from 'vitest';
import { createKoi, type Bounds, type Koi } from '../src/koi';
import {
  createMinnows,
  fitMinnowsInside,
  FLEE_DISTANCE,
  MAX_SPEED,
  MIN_SPEED,
  scatterMinnows,
  stepMinnows,
  type Minnow,
} from '../src/minnows';
import { paintMinnows } from '../src/paint';
import { seededRandom } from '../src/random';

const pond: Bounds = { width: 320, height: 180 };
const STEP = 1 / 60;

function run(fish: Minnow[], koi: Koi[], seconds: number, seed = 1, bounds: Bounds = pond): void {
  const random = seededRandom(seed);
  for (let f = 0; f < Math.round(seconds / STEP); f++) stepMinnows(fish, koi, bounds, random, STEP);
}

/** Average distance of each fish from the middle of its school. */
function spread(fish: Minnow[]): number {
  const schools = new Map<number, Minnow[]>();
  for (const f of fish) schools.set(f.school, [...(schools.get(f.school) ?? []), f]);
  let total = 0;
  for (const members of schools.values()) {
    const cx = members.reduce((a, f) => a + f.x, 0) / members.length;
    const cy = members.reduce((a, f) => a + f.y, 0) / members.length;
    for (const f of members) total += Math.hypot(f.x - cx, f.y - cy);
  }
  return total / fish.length;
}

/** A single still koi with its head at (x, y). */
function koiAt(x: number, y: number): Koi {
  const koi = createKoi(seededRandom(1), pond);
  for (const p of koi.body) {
    p.x = x;
    p.y = y;
  }
  return koi;
}

describe('createMinnows', () => {
  it('makes the schools asked for, inside the pond', () => {
    const fish = createMinnows(seededRandom(1), pond, 3, 8);
    expect(fish).toHaveLength(24);
    for (let s = 0; s < 3; s++) expect(fish.filter((f) => f.school === s)).toHaveLength(8);
    for (const f of fish) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThanOrEqual(pond.width - 1);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThanOrEqual(pond.height - 1);
    }
  });

  it('is the same for the same seed', () => {
    expect(createMinnows(seededRandom(2), pond)).toEqual(createMinnows(seededRandom(2), pond));
  });

  it('starts each school bunched together', () => {
    expect(spread(createMinnows(seededRandom(3), pond))).toBeLessThan(8);
  });
});

describe('stepMinnows', () => {
  it('does nothing when no time has passed', () => {
    const fish = createMinnows(seededRandom(1), pond);
    const before = structuredClone(fish);
    stepMinnows(fish, [], pond, seededRandom(1), 0);
    stepMinnows(fish, [], pond, seededRandom(1), Number.NaN);
    expect(fish).toEqual(before);
  });

  it('keeps every minnow inside the pond and within its speed limits for ten minutes', () => {
    for (const seed of [1, 2]) {
      const random = seededRandom(seed);
      const fish = createMinnows(random, pond);
      const koi = Array.from({ length: 13 }, () => createKoi(random, pond));
      run(fish, koi, 600, seed);
      for (const f of fish) {
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x).toBeLessThanOrEqual(pond.width - 1);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.y).toBeLessThanOrEqual(pond.height - 1);
        const speed = Math.hypot(f.vx, f.vy);
        expect(speed).toBeGreaterThanOrEqual(MIN_SPEED - 1e-9);
        expect(speed).toBeLessThanOrEqual(MAX_SPEED + 1e-9);
      }
    }
  });

  it('steers every fish from the same picture, whatever order the list is in', () => {
    // No jitter (random is always 0.5), so only the order could change the result.
    const make = (): Minnow[] => [
      { x: 100, y: 90, vx: 10, vy: 0, school: 0 },
      { x: 110, y: 90, vx: 10, vy: 0, school: 0 },
      { x: 105, y: 97, vx: 8, vy: 4, school: 0 },
    ];
    const forward = make();
    const backward = make().reverse();
    stepMinnows(forward, [], pond, () => 0.5, STEP);
    stepMinnows(backward, [], pond, () => 0.5, STEP);
    backward.reverse();
    for (let i = 0; i < forward.length; i++) {
      expect(backward[i].vx).toBeCloseTo(forward[i].vx, 10);
      expect(backward[i].vy).toBeCloseTo(forward[i].vy, 10);
      expect(backward[i].x).toBeCloseTo(forward[i].x, 10);
      expect(backward[i].y).toBeCloseTo(forward[i].y, 10);
    }
  });

  it('keeps schools together as they swim', () => {
    const fish = createMinnows(seededRandom(4), pond);
    run(fish, [], 60, 4);
    expect(spread(fish)).toBeLessThan(20);
  });

  it('pushes apart two fish on the same spot', () => {
    const fish: Minnow[] = [
      { x: 100, y: 90, vx: 10, vy: 0, school: 0 },
      { x: 100, y: 90, vx: 10, vy: 0, school: 0 },
    ];
    run(fish, [], 1);
    expect(Math.hypot(fish[0].x - fish[1].x, fish[0].y - fish[1].y)).toBeGreaterThan(1);
  });

  it('darts away from a koi', () => {
    const fish: Minnow[] = [{ x: 105, y: 90, vx: -10, vy: 0, school: 0 }]; // swimming toward the koi
    const koi = [koiAt(100, 90)];
    run(fish, koi, 0.5);
    expect(Math.hypot(fish[0].x - 100, fish[0].y - 90)).toBeGreaterThan(5);
    expect(FLEE_DISTANCE).toBeGreaterThan(5);
  });

  it('turns back from the edge', () => {
    const fish: Minnow[] = [{ x: 4, y: 90, vx: -MAX_SPEED, vy: 0, school: 0 }];
    run(fish, [], 2);
    expect(fish[0].vx).toBeGreaterThan(0);
  });
});

describe('fitMinnowsInside', () => {
  it('moves minnows outside a smaller pond onto its last visible pixels', () => {
    const fish: Minnow[] = [
      { x: 300, y: 170, vx: 10, vy: 0, school: 0 },
      { x: 50, y: 40, vx: 10, vy: 0, school: 0 },
    ];
    fitMinnowsInside(fish, { width: 120, height: 80 });
    expect(fish[0]).toMatchObject({ x: 119, y: 79 });
    expect(fish[1]).toMatchObject({ x: 50, y: 40 });
  });

  it('leaves a fitted minnow visible, even facing away from the pond', () => {
    const W = 120;
    const H = 80;
    const fish: Minnow[] = [
      { x: 300, y: 40, vx: -10, vy: 0, school: 0 }, // right of the pond, facing left
      { x: 60, y: 200, vx: 0, vy: -10, school: 0 }, // below the pond, facing up
    ];
    fitMinnowsInside(fish, { width: W, height: H });
    for (const f of fish) {
      const out = new Uint8ClampedArray(W * H * 4);
      paintMinnows(out, W, H, [f], { head: [1, 2, 3], tail: [4, 5, 6] });
      let painted = 0;
      for (let i = 3; i < out.length; i += 4) if (out[i] !== 0) painted++;
      expect(painted).toBeGreaterThan(0);
    }
  });
});

describe('scatterMinnows', () => {
  it('sends every minnow straight away from the point at top speed', () => {
    const fish: Minnow[] = [
      { x: 110, y: 90, vx: -5, vy: 0, school: 0 },
      { x: 100, y: 70, vx: 0, vy: 5, school: 1 },
    ];
    scatterMinnows(fish, { x: 100, y: 90 }, seededRandom(1));
    expect(fish[0].vx).toBeCloseTo(MAX_SPEED);
    expect(fish[0].vy).toBeCloseTo(0);
    expect(fish[1].vx).toBeCloseTo(0);
    expect(fish[1].vy).toBeCloseTo(-MAX_SPEED);
  });

  it('picks a direction for a minnow right on the point', () => {
    const fish: Minnow[] = [{ x: 100, y: 90, vx: 0, vy: 0, school: 0 }];
    scatterMinnows(fish, { x: 100, y: 90 }, () => 0);
    expect(Math.hypot(fish[0].vx, fish[0].vy)).toBeCloseTo(MAX_SPEED);
  });
});

describe('paintMinnows', () => {
  const W = 20;
  const H = 10;
  const colours = { head: [10, 20, 30] as const, tail: [40, 50, 60] as const };

  function pixel(out: Uint8ClampedArray, x: number, y: number): number[] {
    const i = (y * W + x) * 4;
    return [out[i], out[i + 1], out[i + 2], out[i + 3]];
  }

  it('paints a head and a tail trailing behind the way it swims', () => {
    const out = new Uint8ClampedArray(W * H * 4);
    paintMinnows(out, W, H, [{ x: 10.5, y: 5.5, vx: 10, vy: 0, school: 0 }], colours); // swimming right
    expect(pixel(out, 10, 5)).toEqual([10, 20, 30, 255]);
    expect(pixel(out, 9, 5)).toEqual([10, 20, 30, 255]);
    expect(pixel(out, 8, 5)).toEqual([40, 50, 60, 255]);
    expect(pixel(out, 11, 5)).toEqual([0, 0, 0, 0]);
  });

  it('clips fish at the edges', () => {
    const out = new Uint8ClampedArray(W * H * 4);
    paintMinnows(out, W, H, [{ x: 0, y: 0, vx: 10, vy: 10, school: 0 }, { x: W, y: H, vx: 0, vy: 0, school: 0 }], colours);
    expect(out.length).toBe(W * H * 4);
    expect(pixel(out, 0, 0)).toEqual([10, 20, 30, 255]);
  });
});
