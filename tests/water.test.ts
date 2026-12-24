import { describe, expect, it } from 'vitest';
import type { Rgb } from '../src/color';
import {
  buildShades,
  caustic,
  edgeShade,
  lightBand,
  renderWater,
  SHADE_LEVELS,
  shadeLevel,
  SUNLIGHT,
  waterBrightness,
} from '../src/water';

const W = 64;
const H = 36;
const palette = {
  deep: [10, 40, 30] as Rgb,
  shallow: [40, 150, 110] as Rgb,
  light: [160, 240, 200] as Rgb,
};

/** Every pixel position of a W x H buffer. */
function* pixels(): Generator<[number, number]> {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) yield [x, y];
}

describe('edgeShade', () => {
  it('is open in the middle and dark in the corners', () => {
    expect(edgeShade(W / 2, H / 2, W, H)).toBeLessThan(0.01);
    expect(edgeShade(0, 0, W, H)).toBeGreaterThan(0.9);
    expect(edgeShade(W - 1, H - 1, W, H)).toBeGreaterThan(0.9);
  });

  it('is symmetric', () => {
    expect(edgeShade(3, 5, W, H)).toBeCloseTo(edgeShade(W - 1 - 3, H - 1 - 5, W, H));
  });
});

describe('caustic', () => {
  it('stays between 0 and 1', () => {
    for (const [x, y] of pixels()) {
      const c = caustic(x, y, 12.3);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
  });

  it('draws thin lines, not a flood or nothing', () => {
    let lit = 0;
    for (const [x, y] of pixels()) if (caustic(x, y, 4) > 0) lit++;
    const share = lit / (W * H);
    expect(share).toBeGreaterThan(0.02);
    expect(share).toBeLessThan(0.4);
  });

  it('is the same for the same time and moves over time', () => {
    expect(caustic(10, 20, 3)).toBe(caustic(10, 20, 3));
    let changed = 0;
    for (const [x, y] of pixels()) if (caustic(x, y, 0) !== caustic(x, y, 2)) changed++;
    expect(changed).toBeGreaterThan(0);
  });
});

describe('lightBand', () => {
  it('stays between 0 and 1 and drifts over time', () => {
    for (const [x, y] of pixels()) {
      const b = lightBand(x, y, 7, W, H);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
    }
    expect(lightBand(10, 10, 0, W, H)).not.toBe(lightBand(10, 10, 30, W, H));
  });
});

describe('shadeLevel', () => {
  it('maps 0 to the darkest shade and 1 to the brightest', () => {
    expect(shadeLevel(0)).toBe(0);
    expect(shadeLevel(1)).toBe(SHADE_LEVELS - 1);
    expect(shadeLevel(0.5, 4)).toBe(2);
  });

  it('clamps out-of-range and missing values', () => {
    expect(shadeLevel(-3)).toBe(0);
    expect(shadeLevel(9)).toBe(SHADE_LEVELS - 1);
    expect(shadeLevel(Number.NaN)).toBe(0);
  });
});

describe('buildShades', () => {
  it('runs from deep to light', () => {
    const shades = buildShades(palette);
    expect(shades).toHaveLength(SHADE_LEVELS);
    expect(shades[0]).toEqual(palette.deep);
    expect(shades[SHADE_LEVELS - 1]).toEqual(palette.light);
  });

  it('gets brighter at every step', () => {
    const shades = buildShades(palette);
    for (let i = 1; i < shades.length; i++) {
      expect(shades[i][1]).toBeGreaterThan(shades[i - 1][1]);
    }
  });

  it('handles a single shade', () => {
    expect(buildShades(palette, 1)).toEqual([palette.deep]);
  });
});

describe('waterBrightness', () => {
  it('stays between 0 and 1', () => {
    for (const [x, y] of pixels()) {
      const b = waterBrightness(x, y, 5, W, H);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
    }
  });
});

describe('weather light', () => {
  it('uses full sunlight by default', () => {
    expect(waterBrightness(10, 10, 3, W, H)).toBe(waterBrightness(10, 10, 3, W, H, SUNLIGHT));
  });

  it('dims the light lines and band when they are turned down, and never brightens', () => {
    const dull = { caustics: 0.2, band: 0.2 };
    let dimmer = 0;
    for (const [x, y] of pixels()) {
      const sunny = waterBrightness(x, y, 4, W, H);
      const grey = waterBrightness(x, y, 4, W, H, dull);
      expect(grey).toBeLessThanOrEqual(sunny + 1e-12);
      if (grey < sunny) dimmer++;
    }
    expect(dimmer).toBeGreaterThan(0);
  });

  it('leaves only the open-middle shading with no light at all', () => {
    const none = { caustics: 0, band: 0 };
    expect(waterBrightness(W / 2, H / 2, 4, W, H, none)).toBeCloseTo(0.6, 1);
  });
});

describe('renderWater', () => {
  const shades = buildShades(palette);

  function render(seconds: number): Uint8ClampedArray {
    const out = new Uint8ClampedArray(W * H * 4);
    renderWater(out, W, H, seconds, shades);
    return out;
  }

  it('fills every pixel with an opaque shade from the palette', () => {
    const out = render(1);
    const allowed = new Set(shades.map((s) => s.join(',')));
    for (let i = 0; i < out.length; i += 4) {
      expect(out[i + 3]).toBe(255);
      expect(allowed.has(`${out[i]},${out[i + 1]},${out[i + 2]}`)).toBe(true);
    }
  });

  it('is darker in the corner than in the middle', () => {
    const out = render(1);
    const green = (x: number, y: number) => out[(y * W + x) * 4 + 1];
    expect(green(0, 0)).toBeLessThan(green(W / 2, H / 2));
  });

  it('gives the same picture for the same time', () => {
    expect(render(2.5)).toEqual(render(2.5));
  });

  it('rejects a buffer of the wrong size or an empty palette', () => {
    expect(() => renderWater(new Uint8ClampedArray(10), W, H, 0, shades)).toThrow(RangeError);
    expect(() => renderWater(new Uint8ClampedArray(W * H * 4), W, H, 0, [])).toThrow(RangeError);
  });
});
