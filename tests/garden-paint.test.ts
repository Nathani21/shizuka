import { describe, expect, it } from 'vitest';
import type { LilyPad } from '../src/garden';
import {
  markPadShadow,
  PAD_SHADOW_OFFSET,
  paintDuckweed,
  paintPad,
  SLIT_HALF_ANGLE,
  type GardenColours,
} from '../src/paint';

const W = 40;
const H = 30;

const colours: GardenColours = {
  pads: [
    [60, 140, 60],
    [70, 150, 65],
  ],
  padRim: [40, 100, 40],
  padLight: [120, 190, 100],
  petal: [240, 160, 190],
  petalTip: [250, 225, 235],
  flowerCentre: [245, 215, 75],
  duckweed: [
    [140, 210, 80],
    [110, 185, 60],
  ],
};

function blank(): Uint8ClampedArray {
  return new Uint8ClampedArray(W * H * 4);
}

function pixel(out: Uint8ClampedArray, x: number, y: number): number[] {
  const i = (y * W + x) * 4;
  return [out[i], out[i + 1], out[i + 2], out[i + 3]];
}

/** A pad at (20, 15) whose slit points right. */
function pad(overrides: Partial<LilyPad> = {}): LilyPad {
  return { x: 20, y: 15, radius: 8, slit: 0, tone: 0, flower: null, ...overrides };
}

describe('paintPad', () => {
  it('fills the leaf in its tone, with a darker rim', () => {
    const out = blank();
    paintPad(out, W, H, pad(), colours);
    expect(pixel(out, 18, 17)).toEqual([60, 140, 60, 255]);
    expect(pixel(out, 20, 22)).toEqual([40, 100, 40, 255]); // bottom edge
  });

  it('uses the second green for tone 1', () => {
    const out = blank();
    paintPad(out, W, H, pad({ tone: 1 }), colours);
    expect(pixel(out, 18, 17)).toEqual([70, 150, 65, 255]);
  });

  it('leaves the slit unpainted, so the water shows through', () => {
    const out = blank();
    paintPad(out, W, H, pad(), colours);
    expect(pixel(out, 25, 15)).toEqual([0, 0, 0, 0]); // to the right, inside the slit
    expect(pixel(out, 15, 15)).not.toEqual([0, 0, 0, 0]); // to the left, solid leaf
  });

  it('turns the slit with the pad', () => {
    const out = blank();
    paintPad(out, W, H, pad({ slit: Math.PI / 2 }), colours); // slit points down
    expect(pixel(out, 20, 20)).toEqual([0, 0, 0, 0]);
    expect(pixel(out, 25, 15)).not.toEqual([0, 0, 0, 0]);
    expect(SLIT_HALF_ANGLE).toBeGreaterThan(0);
  });

  it('lights the top-left edge', () => {
    const out = blank();
    paintPad(out, W, H, pad(), colours);
    expect(pixel(out, 15, 10)).toEqual([120, 190, 100, 255]);
  });

  it('paints a lotus flower with a yellow centre', () => {
    const out = blank();
    paintPad(out, W, H, pad({ flower: { petals: 5, turn: 0, dx: -2, dy: 0 } }), colours);
    expect(pixel(out, 18, 15)).toEqual([245, 215, 75, 255]);
    let petals = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (pixel(out, x, y)[0] === 240) petals++;
    expect(petals).toBeGreaterThan(5);
  });

  it('clips pads that hang off the edge', () => {
    const out = blank();
    paintPad(out, W, H, pad({ x: 1, y: 1 }), colours);
    paintPad(out, W, H, pad({ x: W - 1, y: H - 1, flower: { petals: 6, turn: 1, dx: 1, dy: 1 } }), colours);
    expect(out.length).toBe(W * H * 4);
    expect(pixel(out, 0, 0)[3]).toBe(255);
  });
});

describe('markPadShadow', () => {
  it('marks a circle offset down and to the right', () => {
    const mask = new Uint8Array(W * H);
    markPadShadow(mask, W, H, pad());
    expect(mask[(15 + PAD_SHADOW_OFFSET.y) * W + 20 + PAD_SHADOW_OFFSET.x]).toBe(1);
    expect(mask[0]).toBe(0);
  });
});

describe('paintDuckweed', () => {
  it('paints one pixel per speck in its tone', () => {
    const out = blank();
    paintDuckweed(out, W, H, [{ x: 3, y: 4, tone: 0 }, { x: 5, y: 6, tone: 1 }], colours);
    expect(pixel(out, 3, 4)).toEqual([140, 210, 80, 255]);
    expect(pixel(out, 5, 6)).toEqual([110, 185, 60, 255]);
    expect(pixel(out, 4, 4)).toEqual([0, 0, 0, 0]);
  });

  it('skips specks outside the buffer', () => {
    const out = blank();
    paintDuckweed(out, W, H, [{ x: -1, y: 0, tone: 0 }, { x: W, y: 0, tone: 0 }, { x: 0, y: H, tone: 0 }], colours);
    expect(out.every((v) => v === 0)).toBe(true);
  });
});
