import { describe, expect, it } from 'vitest';
import type { Rgb } from '../src/color';
import { createLook, KOI_FAMILIES, type KoiColours, type Spot } from '../src/families';
import { createKoi, type Koi } from '../src/koi';
import {
  applyShadow,
  bodyRadius,
  fillCircle,
  markCircle,
  markKoiShadow,
  paintKoi,
  SHADOW_KEEP,
  SHADOW_OFFSET,
} from '../src/paint';
import { seededRandom } from '../src/random';

const W = 40;
const H = 30;
const red: Rgb = [200, 30, 40];

function blank(): Uint8ClampedArray {
  return new Uint8ClampedArray(W * H * 4);
}

function pixel(out: Uint8ClampedArray, x: number, y: number): number[] {
  const i = (y * W + x) * 4;
  return [out[i], out[i + 1], out[i + 2], out[i + 3]];
}

describe('fillCircle', () => {
  it('paints inside the circle and leaves the rest alone', () => {
    const out = blank();
    fillCircle(out, W, H, 20, 15, 3, red);
    expect(pixel(out, 20, 15)).toEqual([200, 30, 40, 255]);
    expect(pixel(out, 21, 16)).toEqual([200, 30, 40, 255]);
    expect(pixel(out, 25, 15)).toEqual([0, 0, 0, 0]);
    expect(pixel(out, 20, 20)).toEqual([0, 0, 0, 0]);
  });

  it('always paints the centre pixel of a tiny circle', () => {
    const out = blank();
    fillCircle(out, W, H, 10.2, 10.9, 0.1, red);
    expect(pixel(out, 10, 10)).toEqual([200, 30, 40, 255]);
  });

  it('clips at the edges without writing outside the buffer', () => {
    const out = blank();
    fillCircle(out, W, H, 0, 0, 5, red);
    fillCircle(out, W, H, W, H, 5, red);
    fillCircle(out, W, H, -100, -100, 5, red);
    expect(pixel(out, 0, 0)).toEqual([200, 30, 40, 255]);
    expect(pixel(out, W - 1, H - 1)).toEqual([200, 30, 40, 255]);
    expect(out.length).toBe(W * H * 4);
  });
});

describe('applyShadow', () => {
  it('darkens marked pixels once, even where shadows overlap', () => {
    const out = blank().fill(200);
    const mask = new Uint8Array(W * H);
    markCircle(mask, W, H, 20, 15, 3);
    markCircle(mask, W, H, 21, 15, 3);
    applyShadow(out, mask);
    const dark = Math.floor(200 * SHADOW_KEEP);
    expect(pixel(out, 20, 15)).toEqual([dark, dark, dark, 200]);
    expect(pixel(out, 0, 0)).toEqual([200, 200, 200, 200]);
  });

  it('clears the mask for the next frame', () => {
    const mask = new Uint8Array(W * H);
    markCircle(mask, W, H, 20, 15, 3);
    applyShadow(blank(), mask);
    expect(mask.every((m) => m === 0)).toBe(true);
  });

  it('rejects a mask of the wrong size', () => {
    expect(() => applyShadow(blank(), new Uint8Array(5))).toThrow(RangeError);
  });
});

describe('bodyRadius', () => {
  it('is widest near the head and thinnest at the tail', () => {
    expect(bodyRadius(2, 1)).toBeGreaterThan(bodyRadius(0, 1));
    expect(bodyRadius(9, 1)).toBeLessThan(bodyRadius(2, 1));
    expect(bodyRadius(2, 2)).toBeCloseTo(bodyRadius(2, 1) * 2);
  });

  it('uses the nearest end for points past the table', () => {
    expect(bodyRadius(-1, 1)).toBe(bodyRadius(0, 1));
    expect(bodyRadius(50, 1)).toBe(bodyRadius(9, 1));
  });
});

describe('koi painting', () => {
  const pond = { width: W, height: H };
  const colours: KoiColours = {
    body: [240, 235, 225],
    accent: [200, 30, 40],
    marking: [20, 20, 25],
    fins: [210, 200, 190],
  };

  /** A koi lying straight along y = 15, facing right, head at x = 30. */
  function straightKoi(): Koi {
    const koi = createKoi(seededRandom(1), pond);
    koi.size = 1;
    koi.body.forEach((p, i) => {
      p.x = 30 - i * 2.8;
      p.y = 15;
    });
    return koi;
  }

  /** Pixels that are painted (not still blank). */
  function painted(out: Uint8ClampedArray): Set<number> {
    const set = new Set<number>();
    for (let p = 0; p < out.length / 4; p++) if (out[p * 4 + 3] !== 0) set.add(p);
    return set;
  }

  it('paints the body over the head', () => {
    const koi = createKoi(seededRandom(1), pond);
    const out = blank();
    paintKoi(out, W, H, koi, colours);
    const head = koi.body[0];
    expect(pixel(out, Math.floor(head.x), Math.floor(head.y))).toEqual([240, 235, 225, 255]);
  });

  it('casts the shadow down and to the right of the body', () => {
    const koi = createKoi(seededRandom(2), pond);
    // Move the koi so its widest point sits at (15, 12), well inside the buffer.
    const dx = 15 - koi.body[2].x;
    const dy = 12 - koi.body[2].y;
    for (const p of koi.body) {
      p.x += dx;
      p.y += dy;
    }
    const mask = new Uint8Array(W * H);
    markKoiShadow(mask, W, H, koi);
    expect(mask[(12 + SHADOW_OFFSET.y) * W + 15 + SHADOW_OFFSET.x]).toBe(1);
    expect(mask[0]).toBe(0);
  });
  it('paints an accent patch on its body point', () => {
    const koi = straightKoi();
    const out = blank();
    const spot: Spot = { at: 2, side: 0, radius: 0.6, kind: 'accent' };
    paintKoi(out, W, H, koi, colours, [spot]);
    const p = koi.body[2];
    expect(pixel(out, Math.floor(p.x), Math.floor(p.y))).toEqual([200, 30, 40, 255]);
  });

  it('paints markings in the marking colour', () => {
    const koi = straightKoi();
    const out = blank();
    paintKoi(out, W, H, koi, colours, [{ at: 3, side: 0, radius: 0.5, kind: 'marking' }]);
    const p = koi.body[3];
    expect(pixel(out, Math.floor(p.x), Math.floor(p.y))).toEqual([20, 20, 25, 255]);
  });

  it('never lets patches change the outline of the koi', () => {
    const random = seededRandom(7);
    for (const family of KOI_FAMILIES) {
      for (let n = 0; n < 20; n++) {
        const koi = createKoi(random, pond);
        const look = createLook(random, family);
        const plain = blank();
        const patterned = blank();
        paintKoi(plain, W, H, koi, colours);
        paintKoi(patterned, W, H, koi, colours, look.spots);
        expect(painted(patterned)).toEqual(painted(plain));
      }
    }
  });

  it('keeps extreme patches inside the body too', () => {
    const koi = straightKoi();
    const plain = blank();
    const patterned = blank();
    const extremes: Spot[] = [
      { at: 0, side: 1, radius: 0.01, kind: 'accent' },
      { at: 7, side: -1, radius: 0.01, kind: 'marking' },
      { at: 9, side: 5, radius: 3, kind: 'accent' },
      { at: -4, side: -5, radius: -1, kind: 'marking' },
    ];
    paintKoi(plain, W, H, koi, colours);
    paintKoi(patterned, W, H, koi, colours, extremes);
    expect(painted(patterned)).toEqual(painted(plain));
  });
});
