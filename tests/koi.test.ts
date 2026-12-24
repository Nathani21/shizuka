import { describe, expect, it } from 'vitest';
import {
  angleDifference,
  createKoi,
  EDGE_MARGIN,
  fitKoiInside,
  followBody,
  KOI_POINTS,
  MAX_TURN_RATE,
  POINT_SPACING,
  scatterKoi,
  steerKoi,
  type Bounds,
  type Koi,
} from '../src/koi';
import { seededRandom } from '../src/random';

const pond: Bounds = { width: 320, height: 180 };
const STEP = 1 / 60;

function gap(koi: Koi, i: number): number {
  const a = koi.body[i - 1];
  const b = koi.body[i];
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** A koi at (x, y) facing `heading`, built through createKoi and then moved there. */
function koiAt(x: number, y: number, heading: number, seed = 1): Koi {
  const koi = createKoi(seededRandom(seed), pond);
  koi.heading = heading;
  koi.wander = 0;
  koi.body[0].x = x;
  koi.body[0].y = y;
  for (let i = 1; i < koi.body.length; i++) {
    koi.body[i].x = x - Math.cos(heading) * POINT_SPACING * koi.size * i;
    koi.body[i].y = y - Math.sin(heading) * POINT_SPACING * koi.size * i;
  }
  return koi;
}

describe('angleDifference', () => {
  it('gives the shortest signed turn', () => {
    expect(angleDifference(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(angleDifference(Math.PI / 2, 0)).toBeCloseTo(-Math.PI / 2);
  });

  it('turns the short way across the 0 / 2π line', () => {
    expect(angleDifference(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(angleDifference(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
  });

  it('always lands between -π and π', () => {
    for (let a = -10; a <= 10; a += 0.7) {
      for (let b = -10; b <= 10; b += 0.9) {
        const d = angleDifference(a, b);
        expect(Math.abs(d)).toBeLessThanOrEqual(Math.PI + 1e-9);
      }
    }
  });
});

describe('followBody', () => {
  it('keeps every point exactly one spacing behind the one before', () => {
    const koi = koiAt(100, 90, 0);
    koi.body[0].x += 30;
    koi.body[0].y -= 12;
    followBody(koi.body, 2.5);
    for (let i = 1; i < koi.body.length; i++) expect(gap(koi, i)).toBeCloseTo(2.5);
  });

  it('separates points that sit on top of each other', () => {
    const body = [{ x: 5, y: 5 }, { x: 5, y: 5 }];
    followBody(body, 2);
    expect(body[1]).toEqual({ x: 3, y: 5 });
  });
});

describe('fitKoiInside', () => {
  function inside(koi: Koi, b: Bounds): boolean {
    return koi.body.every((p) => p.x >= 0 && p.x <= b.width && p.y >= 0 && p.y <= b.height);
  }

  it('moves a koi left outside a smaller pond back in, without moving time', () => {
    const koi = koiAt(300, 170, 0);
    const small: Bounds = { width: 120, height: 80 };
    expect(inside(koi, small)).toBe(false);
    fitKoiInside(koi, small);
    expect(inside(koi, small)).toBe(true);
  });

  it('keeps the body shape', () => {
    const koi = koiAt(300, 170, 0.7);
    const before = koi.body.map((p, i) => (i === 0 ? 0 : gap(koi, i)));
    const heading = koi.heading;
    fitKoiInside(koi, { width: 120, height: 80 });
    for (let i = 1; i < koi.body.length; i++) expect(gap(koi, i)).toBeCloseTo(before[i]);
    expect(koi.heading).toBeCloseTo(heading);
  });

  it('pulls in a koi that sticks out past the top left', () => {
    const koi = koiAt(-5, -8, Math.PI / 4);
    fitKoiInside(koi, pond);
    expect(inside(koi, pond)).toBe(true);
  });

  it('leaves a koi that already fits exactly where it is', () => {
    const koi = koiAt(100, 90, 0);
    const before = structuredClone(koi);
    fitKoiInside(koi, pond);
    expect(koi).toEqual(before);
  });

  it('lines a koi up with the left edge when the pond is narrower than the koi', () => {
    const koi = koiAt(100, 90, 0); // facing right, so its body lies along one row
    fitKoiInside(koi, { width: 5, height: 5 });
    expect(Math.min(...koi.body.map((p) => p.x))).toBeCloseTo(0);
    for (const p of koi.body) {
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(5);
    }
  });
});

describe('createKoi', () => {
  it('starts inside the pond, away from the edges', () => {
    const random = seededRandom(9);
    for (let n = 0; n < 50; n++) {
      const head = createKoi(random, pond).body[0];
      expect(head.x).toBeGreaterThanOrEqual(EDGE_MARGIN);
      expect(head.x).toBeLessThanOrEqual(pond.width - EDGE_MARGIN);
      expect(head.y).toBeGreaterThanOrEqual(EDGE_MARGIN);
      expect(head.y).toBeLessThanOrEqual(pond.height - EDGE_MARGIN);
    }
  });

  it('lays its body out in a straight line behind the head', () => {
    const koi = createKoi(seededRandom(4), pond);
    expect(koi.body).toHaveLength(KOI_POINTS);
    for (let i = 1; i < KOI_POINTS; i++) expect(gap(koi, i)).toBeCloseTo(POINT_SPACING * koi.size);
  });

  it('is the same koi for the same seed', () => {
    expect(createKoi(seededRandom(5), pond)).toEqual(createKoi(seededRandom(5), pond));
  });

  it('still fits in a tiny pond', () => {
    const head = createKoi(seededRandom(6), { width: 30, height: 20 }).body[0];
    expect(head.x).toBeGreaterThanOrEqual(0);
    expect(head.x).toBeLessThanOrEqual(30);
    expect(head.y).toBeGreaterThanOrEqual(0);
    expect(head.y).toBeLessThanOrEqual(20);
  });
});

describe('steerKoi', () => {
  it('does nothing when no time has passed', () => {
    const koi = koiAt(100, 90, 0);
    const before = structuredClone(koi);
    steerKoi(koi, [koi], pond, seededRandom(1), 0);
    steerKoi(koi, [koi], pond, seededRandom(1), -1);
    steerKoi(koi, [koi], pond, seededRandom(1), Number.NaN);
    expect(koi).toEqual(before);
  });

  it('swims forward', () => {
    const koi = koiAt(100, 90, 0);
    for (let f = 0; f < 60; f++) steerKoi(koi, [koi], pond, seededRandom(f), STEP);
    expect(koi.body[0].x).toBeGreaterThan(105);
  });

  it('turns back from an edge it is heading toward', () => {
    const koi = koiAt(10, 90, Math.PI); // near the left edge, facing left
    for (let f = 0; f < 180; f++) steerKoi(koi, [koi], pond, seededRandom(f), STEP);
    expect(Math.cos(koi.heading)).toBeGreaterThan(0);
  });

  it('never turns faster than the limit', () => {
    const koi = koiAt(2, 2, Math.PI * 1.25); // in a corner, facing into it
    const random = seededRandom(11);
    for (let f = 0; f < 120; f++) {
      const before = koi.heading;
      steerKoi(koi, [koi], pond, random, STEP);
      expect(Math.abs(angleDifference(before, koi.heading))).toBeLessThanOrEqual(MAX_TURN_RATE * STEP + 1e-9);
    }
  });

  it('moves apart from a koi that is too close', () => {
    const a = koiAt(100, 90, 0, 1);
    const b = koiAt(100, 95, 0, 2);
    const school = [a, b];
    const random = seededRandom(12);
    for (let f = 0; f < 120; f++) for (const koi of school) steerKoi(koi, school, pond, random, STEP);
    const distance = Math.hypot(a.body[0].x - b.body[0].x, a.body[0].y - b.body[0].y);
    expect(distance).toBeGreaterThan(5);
  });

  it('keeps a whole school inside the pond for ten minutes', () => {
    for (const seed of [1, 2, 3]) {
      const random = seededRandom(seed);
      const school = Array.from({ length: 13 }, () => createKoi(random, pond));
      for (let f = 0; f < 60 * 600; f++) {
        for (const koi of school) steerKoi(koi, school, pond, random, STEP);
      }
      for (const koi of school) {
        const head = koi.body[0];
        expect(head.x).toBeGreaterThanOrEqual(0);
        expect(head.x).toBeLessThanOrEqual(pond.width);
        expect(head.y).toBeGreaterThanOrEqual(0);
        expect(head.y).toBeLessThanOrEqual(pond.height);
        expect(koi.speed).toBeLessThanOrEqual(koi.cruiseSpeed * 2);
        for (let i = 1; i < koi.body.length; i++) expect(gap(koi, i)).toBeCloseTo(POINT_SPACING * koi.size);
      }
    }
  });

  it('swims back into a pond that got smaller', () => {
    const koi = koiAt(300, 170, 0);
    const small: Bounds = { width: 120, height: 80 };
    const random = seededRandom(13);
    for (let f = 0; f < 60 * 30; f++) steerKoi(koi, [koi], small, random, STEP);
    expect(koi.body[0].x).toBeLessThanOrEqual(small.width);
    expect(koi.body[0].y).toBeLessThanOrEqual(small.height);
  });
});

describe('scatterKoi', () => {
  it('turns a koi to face away from the point and speeds it up', () => {
    const koi = koiAt(150, 90, Math.PI); // right of the middle, facing left (toward it)
    scatterKoi(koi, { x: 100, y: 90 }, seededRandom(1));
    expect(Math.cos(koi.heading)).toBeCloseTo(1);
    expect(koi.speed).toBeCloseTo(koi.cruiseSpeed * 2);
    expect(koi.wander).toBe(0);
  });

  it('picks a direction for a koi right on the point', () => {
    const koi = koiAt(100, 90, 0);
    scatterKoi(koi, { x: 100, y: 90 }, () => 0.25);
    expect(koi.heading).toBeCloseTo(Math.PI / 2);
  });

  it('slows back to cruising speed afterwards', () => {
    const koi = koiAt(160, 90, 0);
    scatterKoi(koi, { x: 100, y: 90 }, seededRandom(1));
    const random = seededRandom(2);
    for (let f = 0; f < 60 * 8; f++) steerKoi(koi, [koi], pond, random, STEP);
    expect(koi.speed).toBeCloseTo(koi.cruiseSpeed, 1);
  });
});
