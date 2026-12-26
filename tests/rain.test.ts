import { describe, expect, it } from 'vitest';
import type { Rgb } from '../src/color';
import type { Bounds } from '../src/koi';
import { paintRipples } from '../src/paint';
import {
  clearRain,
  createRain,
  DROPS_PER_1000_PIXELS,
  fitRain,
  MAX_RIPPLE_RADIUS,
  MIN_RIPPLE_RADIUS,
  RIPPLE_SECONDS,
  rippleCapacity,
  settleRain,
  stepRain,
  type Rain,
} from '../src/rain';
import { seededRandom } from '../src/random';

const pond: Bounds = { width: 320, height: 180 };
const STEP = 1 / 60;
const DROPS_PER_SECOND = ((pond.width * pond.height) / 1000) * DROPS_PER_1000_PIXELS;

function run(rain: Rain, seconds: number, raining = true, seed = 1, step = STEP): void {
  const random = seededRandom(seed);
  for (let f = 0; f < Math.round(seconds / step); f++) stepRain(rain, pond, random, step, raining);
}

/** One ripple at (x, y), part-way through its life. */
function oneRipple(x: number, y: number, progress: number, reach = 6): Rain {
  const rain = createRain(pond);
  rain.count = 1;
  rain.x[0] = x;
  rain.y[0] = y;
  rain.age[0] = RIPPLE_SECONDS * progress;
  rain.reach[0] = reach;
  return rain;
}

describe('stepRain', () => {
  it('does nothing when no time has passed', () => {
    const rain = createRain(pond);
    stepRain(rain, pond, seededRandom(1), 0, true);
    stepRain(rain, pond, seededRandom(1), Number.NaN, true);
    expect(rain.count).toBe(0);
    expect(rain.pending).toBe(0);
  });

  it('settles at a steady number of ripples', () => {
    const rain = createRain(pond);
    run(rain, 10);
    const expected = DROPS_PER_SECOND * RIPPLE_SECONDS;
    expect(rain.count).toBeGreaterThan(expected * 0.9);
    expect(rain.count).toBeLessThan(expected * 1.1);
  });

  it('rains as hard at 30 frames per second as at 144', () => {
    const slow = createRain(pond);
    const fast = createRain(pond);
    run(slow, 5, true, 1, 1 / 30);
    run(fast, 5, true, 1, 1 / 144);
    expect(Math.abs(slow.count - fast.count)).toBeLessThanOrEqual(3);
  });

  it('keeps every ripple on the pond, in its size range and still alive', () => {
    const rain = createRain(pond);
    run(rain, 10);
    for (let i = 0; i < rain.count; i++) {
      expect(rain.x[i]).toBeGreaterThanOrEqual(0);
      expect(rain.x[i]).toBeLessThanOrEqual(pond.width);
      expect(rain.y[i]).toBeGreaterThanOrEqual(0);
      expect(rain.y[i]).toBeLessThanOrEqual(pond.height);
      expect(rain.reach[i]).toBeGreaterThanOrEqual(MIN_RIPPLE_RADIUS);
      expect(rain.reach[i]).toBeLessThanOrEqual(MAX_RIPPLE_RADIUS);
      expect(rain.age[i]).toBeLessThan(RIPPLE_SECONDS);
    }
  });

  it('lets the last ripples finish after the rain stops', () => {
    const rain = createRain(pond);
    run(rain, 3);
    const before = rain.count;
    run(rain, RIPPLE_SECONDS / 2, false);
    expect(rain.count).toBeGreaterThan(0);
    expect(rain.count).toBeLessThan(before);
    run(rain, RIPPLE_SECONDS, false);
    expect(rain.count).toBe(0);
  });

  it('rains as hard on every pond shape, with room for every drop', () => {
    // 2000x269 is a wide, short window drawn at scale 1.
    const ponds: Bounds[] = [pond, { width: 168, height: 362 }, { width: 2000, height: 269 }, { width: 7680, height: 260 }];
    for (const bounds of ponds) {
      for (const step of [1 / 144, 1 / 60, 0.1]) {
        const rain = createRain(bounds);
        const random = seededRandom(1);
        let most = 0;
        for (let t = 0; t < 5; t += step) {
          stepRain(rain, bounds, random, step, true);
          most = Math.max(most, rain.count);
        }
        const expected = ((bounds.width * bounds.height) / 1000) * DROPS_PER_1000_PIXELS * RIPPLE_SECONDS;
        expect(rain.count).toBeGreaterThan(expected * 0.9);
        expect(most).toBeLessThan(rippleCapacity(bounds)); // never full, so no drop was skipped
      }
    }
  });
});

describe('fitRain', () => {
  it('makes room for a bigger pond and keeps the ripples already there', () => {
    const wide: Bounds = { width: 2000, height: 269 };
    const rain = createRain(pond);
    run(rain, 2);
    const count = rain.count;
    const xs = [...rain.x.slice(0, count)];
    fitRain(rain, wide);
    expect(rain.count).toBe(count);
    expect([...rain.x.slice(0, count)]).toEqual(xs);
    for (const list of [rain.x, rain.y, rain.age, rain.reach]) expect(list.length).toBe(rippleCapacity(wide));
  });

  it('keeps the same arrays when they are already big enough', () => {
    const rain = createRain(pond);
    const before = rain.x;
    fitRain(rain, { width: 100, height: 100 });
    expect(rain.x).toBe(before);
  });
});

describe('settleRain and clearRain', () => {
  it('fills the pond at once with ripples of many ages', () => {
    const rain = createRain(pond);
    settleRain(rain, pond, seededRandom(1));
    expect(rain.count).toBeGreaterThan(DROPS_PER_SECOND * RIPPLE_SECONDS * 0.8);
    const ages = rain.age.slice(0, rain.count);
    expect(Math.min(...ages)).toBeLessThan(RIPPLE_SECONDS * 0.2);
    expect(Math.max(...ages)).toBeGreaterThan(RIPPLE_SECONDS * 0.8);
  });

  it('starts over instead of piling up', () => {
    const rain = createRain(pond);
    settleRain(rain, pond, seededRandom(1));
    const once = rain.count;
    settleRain(rain, pond, seededRandom(1));
    expect(rain.count).toBe(once);
    clearRain(rain);
    expect(rain.count).toBe(0);
  });
});

describe('paintRipples', () => {
  const W = 30;
  const H = 20;
  const white: Rgb = [255, 255, 255];

  function grey(): Uint8ClampedArray {
    return new Uint8ClampedArray(W * H * 4).fill(100);
  }

  function red(out: Uint8ClampedArray, x: number, y: number): number {
    return out[(y * W + x) * 4];
  }

  it('starts as a single pixel', () => {
    const out = grey();
    paintRipples(out, W, H, oneRipple(15.7, 10.2, 0), white);
    let changed = 0;
    for (let i = 0; i < out.length; i += 4) if (out[i] !== 100) changed++;
    expect(changed).toBe(1);
    expect(red(out, 15, 10)).toBeGreaterThan(100);
  });

  it('spreads into an even ring with an empty middle', () => {
    const out = grey();
    paintRipples(out, W, H, oneRipple(15, 10, 0.5), white); // radius 3
    expect(red(out, 15, 10)).toBe(100);
    for (const [x, y] of [[18, 10], [12, 10], [15, 13], [15, 7]]) expect(red(out, x, y)).toBeGreaterThan(100);
    expect(red(out, 20, 10)).toBe(100);
  });

  it('fades as it spreads and leaves alpha alone', () => {
    const early = grey();
    const late = grey();
    paintRipples(early, W, H, oneRipple(15, 10, 0.25, 4), white); // radius 1
    paintRipples(late, W, H, oneRipple(15, 10, 0.75, 4), white); // radius 3
    expect(red(early, 16, 10)).toBeGreaterThan(red(late, 18, 10));
    expect(red(late, 18, 10)).toBeGreaterThan(100);
    for (let i = 3; i < early.length; i += 4) expect(early[i]).toBe(100);
  });

  it('clips at the edges instead of wrapping to the other side', () => {
    const out = grey();
    paintRipples(out, W, H, oneRipple(0, 0, 0.5), white);
    paintRipples(out, W, H, oneRipple(W, H, 0.5), white);
    expect(red(out, 3, 0)).toBeGreaterThan(100);
    expect(red(out, W - 1, 0)).toBe(100);
    expect(red(out, 0, H - 1)).toBe(100);
  });
});
