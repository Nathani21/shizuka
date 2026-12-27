import { describe, expect, it } from 'vitest';
import type { Rgb } from '../src/color';
import {
  BITE_DISTANCE,
  dropFood,
  fitFoodInside,
  MAX_PELLETS,
  nearestPellet,
  PELLET_SECONDS,
  PELLETS_PER_DROP,
  SMELL_DISTANCE,
  stepFood,
  type Pellet,
} from '../src/food';
import { angleDifference, CHASE_TURN_RATE, createKoi, steerKoi, type Bounds, type Koi } from '../src/koi';
import { paintFood } from '../src/paint';
import { seededRandom } from '../src/random';

const pond: Bounds = { width: 320, height: 180 };
const STEP = 1 / 60;

function koiAt(x: number, y: number, heading: number): Koi {
  const koi = createKoi(seededRandom(1), pond);
  koi.heading = heading;
  koi.body.forEach((p, i) => {
    p.x = x - Math.cos(heading) * 2.8 * i;
    p.y = y - Math.sin(heading) * 2.8 * i;
  });
  return koi;
}

/** Swims the school toward the food until it's all gone; returns the seconds taken. */
function feedUntilGone(food: Pellet[], school: Koi[], seed: number): number {
  const random = seededRandom(seed);
  let t = 0;
  while (food.length > 0) {
    for (const koi of school) steerKoi(koi, school, pond, random, STEP, nearestPellet(food, koi.body[0]));
    stepFood(food, school, STEP);
    t += STEP;
  }
  return t;
}

describe('dropFood', () => {
  it('drops a few pellets near the point', () => {
    const food: Pellet[] = [];
    dropFood(food, { x: 100, y: 90 }, pond, seededRandom(1));
    expect(food).toHaveLength(PELLETS_PER_DROP);
    for (const p of food) expect(Math.hypot(p.x - 100, p.y - 90)).toBeLessThan(7);
  });

  it('keeps pellets inside the pond, even from a tap past its corner', () => {
    const food: Pellet[] = [];
    dropFood(food, { x: -20, y: -20 }, pond, seededRandom(1));
    dropFood(food, { x: 400, y: 400 }, pond, seededRandom(2));
    for (const p of food) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(pond.width - 1);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(pond.height - 1);
    }
  });

  it('keeps pellets on ponds only a few pixels wide', () => {
    for (const size of [1, 2, 3, 4, 5, 6]) {
      const food: Pellet[] = [];
      dropFood(food, { x: 10, y: 10 }, { width: size, height: size }, seededRandom(size));
      dropFood(food, { x: -10, y: -10 }, { width: size, height: size }, seededRandom(size));
      for (const p of food) {
        for (const v of [p.x, p.y]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(size - 1);
        }
      }
    }
  });

  it('replaces the oldest pellets when there are too many', () => {
    const food: Pellet[] = [{ x: 50, y: 50, age: 5 }];
    for (let n = 0; n < 20; n++) dropFood(food, { x: 100, y: 90 }, pond, seededRandom(n));
    expect(food).toHaveLength(MAX_PELLETS);
    expect(food.every((p) => p.age === 0)).toBe(true);
  });
});

describe('nearestPellet', () => {
  it('finds the closest pellet within smelling distance', () => {
    const near: Pellet = { x: 30, y: 0, age: 0 };
    const food: Pellet[] = [{ x: 60, y: 0, age: 0 }, near];
    expect(nearestPellet(food, { x: 0, y: 0 })).toBe(near);
    expect(nearestPellet(food, { x: 61 + SMELL_DISTANCE, y: 0 })).toBeNull();
    expect(nearestPellet([], { x: 0, y: 0 })).toBeNull();
  });
});

describe('stepFood', () => {
  it('removes pellets a koi reaches and keeps the rest', () => {
    const food: Pellet[] = [
      { x: 100 + BITE_DISTANCE - 0.5, y: 90, age: 0 },
      { x: 100 + BITE_DISTANCE + 1, y: 90, age: 0 },
    ];
    stepFood(food, [koiAt(100, 90, 0)], STEP);
    expect(food).toHaveLength(1);
    expect(food[0].x).toBeCloseTo(100 + BITE_DISTANCE + 1);
  });

  it('lets uneaten food sink in the end', () => {
    const food: Pellet[] = [{ x: 100, y: 90, age: 0 }];
    stepFood(food, [], PELLET_SECONDS - 1);
    expect(food).toHaveLength(1);
    stepFood(food, [], 1.5);
    expect(food).toHaveLength(0);
  });

  it('does nothing when no time has passed', () => {
    const food: Pellet[] = [{ x: 100, y: 90, age: 0 }];
    stepFood(food, [koiAt(100, 90, 0)], 0);
    stepFood(food, [koiAt(100, 90, 0)], Number.NaN);
    expect(food).toEqual([{ x: 100, y: 90, age: 0 }]);
  });
});

describe('koi chasing food', () => {
  it('reaches a pellet from any side without circling it', () => {
    for (let k = 0; k < 16; k++) {
      for (const distance of [6, 15, 60]) {
        const angle = (k * Math.PI) / 8;
        const food: Pellet[] = [{ x: 160 + Math.cos(angle) * distance, y: 90 + Math.sin(angle) * distance, age: 0 }];
        expect(feedUntilGone(food, [koiAt(160, 90, 0)], k)).toBeLessThan(8);
      }
    }
  });

  it('reaches food right in the corners', () => {
    for (const corner of [{ x: 0, y: 0 }, { x: 320, y: 0 }, { x: 0, y: 180 }, { x: 320, y: 180 }]) {
      const food: Pellet[] = [];
      dropFood(food, corner, pond, seededRandom(3));
      const koi = koiAt(corner.x === 0 ? 60 : 260, 90, 0);
      expect(feedUntilGone(food, [koi], 4)).toBeLessThan(PELLET_SECONDS * 0.9);
    }
  });

  it('gets eaten well before it sinks when a whole school races for it', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const random = seededRandom(seed);
      const school = Array.from({ length: 13 }, () => createKoi(random, pond));
      const food: Pellet[] = [];
      dropFood(food, { x: random() * pond.width, y: random() * pond.height }, pond, random);
      expect(feedUntilGone(food, school, seed)).toBeLessThan(PELLET_SECONDS * 0.9);
    }
  });

  it('turns no faster than the chase limit', () => {
    const koi = koiAt(160, 90, 0);
    for (let f = 0; f < 60; f++) {
      const before = koi.heading;
      steerKoi(koi, [koi], pond, seededRandom(f), STEP, { x: 100, y: 90 });
      expect(Math.abs(angleDifference(before, koi.heading))).toBeLessThanOrEqual(CHASE_TURN_RATE * STEP + 1e-9);
    }
  });
});

describe('fitFoodInside', () => {
  it('moves food back into a smaller pond', () => {
    const food: Pellet[] = [{ x: 300, y: 170, age: 0 }, { x: 40, y: 30, age: 0 }];
    fitFoodInside(food, { width: 120, height: 80 });
    expect(food[0].x).toBeLessThan(119);
    expect(food[0].y).toBeLessThan(79);
    expect(food[1]).toEqual({ x: 40, y: 30, age: 0 });
  });
});

describe('paintFood', () => {
  const W = 10;
  const H = 8;
  const colours = { top: [200, 150, 100] as Rgb, bottom: [100, 60, 20] as Rgb };
  const red = (out: Uint8ClampedArray, x: number, y: number) => out[(y * W + x) * 4];

  it('paints a two-pixel square, light on top', () => {
    const out = new Uint8ClampedArray(W * H * 4);
    paintFood(out, W, H, [{ x: 4.6, y: 3.2, age: 0 }], colours);
    expect([red(out, 4, 3), red(out, 5, 3), red(out, 4, 4), red(out, 5, 4)]).toEqual([200, 200, 100, 100]);
    expect(red(out, 6, 3)).toBe(0);
  });

  it('fades as it sinks and clips at the edges', () => {
    const out = new Uint8ClampedArray(W * H * 4);
    paintFood(out, W, H, [{ x: W - 1, y: H - 1, age: PELLET_SECONDS - 1 }], colours);
    expect(red(out, W - 1, H - 1)).toBe(100);
    expect(red(out, 0, H - 1)).toBe(0);
  });
});
