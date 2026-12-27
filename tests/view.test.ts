import { describe, expect, it } from 'vitest';
import { fitBuffer, screenToPond, TARGET_SHORT_SIDE } from '../src/view';

describe('fitBuffer', () => {
  it('gives a 320x180 buffer on common 16:9 screens', () => {
    expect(fitBuffer(1920, 1080, 1)).toEqual({ width: 320, height: 180, scale: 6 });
    expect(fitBuffer(1280, 720, 1)).toEqual({ width: 320, height: 180, scale: 4 });
  });

  it('counts device pixels on high-density screens', () => {
    // 1280x720 CSS pixels at 1.5x is a 1920x1080 panel
    expect(fitBuffer(1280, 720, 1.5)).toEqual({ width: 320, height: 180, scale: 6 });
  });

  it('sizes a portrait phone by its width, so the pond is not squeezed', () => {
    // 390x844 at 3x is 1170x2532 device pixels; the old height-based fit gave 84x181
    expect(fitBuffer(390, 844, 3)).toEqual({ width: 168, height: 362, scale: 7 });
  });

  it('keeps the same pixel size when a phone is turned', () => {
    const upright = fitBuffer(390, 844, 3);
    const sideways = fitBuffer(844, 390, 3);
    expect(sideways.scale).toBe(upright.scale);
    expect(sideways).toEqual({ width: upright.height, height: upright.width, scale: upright.scale });
  });

  it('brings the shorter side close to the target on common screens', () => {
    const screens: Array<[number, number, number]> = [
      [1920, 1080, 1],
      [1366, 768, 1],
      [390, 844, 3],
      [360, 800, 3],
      [412, 915, 2.625],
      [768, 1024, 2],
      [1024, 1366, 2],
    ];
    for (const [w, h, dpr] of screens) {
      const { width, height } = fitBuffer(w, h, dpr);
      const short = Math.min(width, height);
      expect(short).toBeGreaterThanOrEqual(TARGET_SHORT_SIDE * 0.85);
      expect(short).toBeLessThanOrEqual(TARGET_SHORT_SIDE * 1.2);
    }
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
    expect(fitBuffer(Number.NaN, 720, Number.NaN)).toEqual({ width: 1, height: 720, scale: 1 });
  });

  it('uses 180 as the default short side', () => {
    expect(TARGET_SHORT_SIDE).toBe(180);
    expect(fitBuffer(800, 600, 1, 300)).toEqual({ width: 400, height: 300, scale: 2 });
  });
});

describe('screenToPond', () => {
  const buffer = { width: 320, height: 180 };

  it('turns a screen position into game pixels', () => {
    const canvas = { left: 0, top: 0, width: 1280, height: 720 };
    expect(screenToPond(640, 360, canvas, buffer)).toEqual({ x: 160, y: 90 });
  });

  it('allows for a canvas that hangs off the screen', () => {
    const canvas = { left: -4, top: -2, width: 1280, height: 720 };
    expect(screenToPond(0, 0, canvas, buffer)).toEqual({ x: 1, y: 0.5 });
  });
});
