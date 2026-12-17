import { describe, expect, it } from 'vitest';
import type { Rgb } from '../src/color';
import { createKoi } from '../src/koi';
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
  const colours = { body: [240, 235, 225] as Rgb, fins: [210, 200, 190] as Rgb };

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
});