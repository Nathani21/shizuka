import { describe, expect, it } from 'vitest';
import { fitBuffer, TARGET_HEIGHT } from '../src/view';

describe('fitBuffer', () => {
  it('gives a 320x180 buffer on common 16:9 screens', () => {
    expect(fitBuffer(1920, 1080, 1)).toEqual({ width: 320, height: 180, scale: 6 });
    expect(fitBuffer(1280, 720, 1)).toEqual({ width: 320, height: 180, scale: 4 });
  });

  it('counts device pixels on high-density screens', () => {
    // 1280x720 CSS pixels at 1.5x is a 1920x1080 panel
    expect(fitBuffer(1280, 720, 1.5)).toEqual({ width: 320, height: 180, scale: 6 });
  });

  it('follows the shape of a portrait phone', () => {
    // 390x844 at 3x is 1170x2532 device pixels
    expect(fitBuffer(390, 844, 3)).toEqual({ width: 84, height: 181, scale: 14 });
  });

  it('never scales below 1 on tiny windows', () => {
    expect(fitBuffer(100, 50, 1)).toEqual({ width: 100, height: 50, scale: 1 });
  });

  it('covers the screen with less than one game pixel to spare', () => {
    const screens: Array<[number, number, number]> = [
      [1366, 768, 1],
      [1536, 864, 1.25],
      [360, 800, 2.75],
      [2560, 1440, 2],
      [1001, 333, 1],
    ];
    for (const [w, h, dpr] of screens) {
      const { width, height, scale } = fitBuffer(w, h, dpr);
      expect(Number.isInteger(scale)).toBe(true);
      expect(width * scale).toBeGreaterThanOrEqual(w * dpr);
      expect(width * scale).toBeLessThan(w * dpr + scale);
      expect(height * scale).toBeGreaterThanOrEqual(h * dpr);
      expect(height * scale).toBeLessThan(h * dpr + scale);
    }
  });

  it('treats zero or missing sizes as 1 instead of crashing', () => {
    expect(fitBuffer(0, 0, 0)).toEqual({ width: 1, height: 1, scale: 1 });
    expect(fitBuffer(Number.NaN, 720, Number.NaN)).toEqual({ width: 1, height: 180, scale: 4 });
  });

  it('uses 180 as the default height', () => {
    expect(TARGET_HEIGHT).toBe(180);
    expect(fitBuffer(800, 600, 1, 300)).toEqual({ width: 400, height: 300, scale: 2 });
  });
});
