import { describe, expect, it } from 'vitest';
import {
  applyGrade,
  blendLooks,
  buildGrade,
  isIdentityGrade,
  nextWeather,
  parseWeather,
  transitionProgress,
  WEATHER_LOOKS,
  WEATHER_NAMES,
  WEATHERS,
  type Grade,
  type Weather,
} from '../src/weather';

describe('weather presets', () => {
  it('has a name and a look for every preset, with whole-number colours', () => {
    for (const weather of WEATHERS) {
      expect(WEATHER_NAMES[weather].length).toBeGreaterThan(0);
      const { water, grade, light } = WEATHER_LOOKS[weather];
      for (const colour of [water.deep, water.shallow, water.light, grade.multiply, grade.haze]) {
        for (const channel of colour) {
          expect(Number.isInteger(channel)).toBe(true);
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
      }
      expect(grade.amount).toBeGreaterThanOrEqual(0);
      expect(grade.amount).toBeLessThanOrEqual(1);
      expect(light.caustics).toBeGreaterThanOrEqual(0);
      expect(light.band).toBeGreaterThanOrEqual(0);
    }
  });

  it('leaves sunny exactly as the pond was before weather existed', () => {
    expect(isIdentityGrade(WEATHER_LOOKS.sunny.grade)).toBe(true);
    expect(WEATHER_LOOKS.sunny.light).toEqual({ caustics: 1, band: 1 });
  });

  it('makes moonlight darker than sunny', () => {
    const sum = (c: readonly number[]) => c[0] + c[1] + c[2];
    expect(sum(WEATHER_LOOKS.moonlight.water.shallow)).toBeLessThan(sum(WEATHER_LOOKS.sunny.water.shallow));
  });
});

describe('nextWeather', () => {
  it('goes through every preset once and wraps back to the first', () => {
    const seen: Weather[] = [WEATHERS[0]];
    let weather: Weather = WEATHERS[0];
    for (let i = 1; i < WEATHERS.length; i++) {
      weather = nextWeather(weather);
      seen.push(weather);
    }
    expect(seen).toEqual([...WEATHERS]);
    expect(nextWeather(weather)).toBe(WEATHERS[0]);
  });
});

describe('parseWeather', () => {
  it('accepts presets and rejects anything else', () => {
    expect(parseWeather('mist')).toBe('mist');
    expect(parseWeather('deep-clear')).toBe('deep-clear');
    expect(parseWeather('rain')).toBeNull();
    expect(parseWeather('')).toBeNull();
    expect(parseWeather('constructor')).toBeNull();
  });
});

describe('blendLooks', () => {
  const a = WEATHER_LOOKS.sunny;
  const b = WEATHER_LOOKS.moonlight;

  it('returns the ends at 0 and 1', () => {
    expect(blendLooks(a, b, 0)).toEqual(a);
    expect(blendLooks(a, b, 1)).toEqual(b);
  });

  it('lands between the two halfway', () => {
    const mid = blendLooks(a, b, 0.5);
    expect(mid.light.caustics).toBeCloseTo((a.light.caustics + b.light.caustics) / 2);
    expect(mid.grade.amount).toBeCloseTo((a.grade.amount + b.grade.amount) / 2);
    const g = mid.water.shallow[1];
    expect(g).toBeLessThanOrEqual(Math.max(a.water.shallow[1], b.water.shallow[1]));
    expect(g).toBeGreaterThanOrEqual(Math.min(a.water.shallow[1], b.water.shallow[1]));
  });

  it('clamps t and treats NaN as the start', () => {
    expect(blendLooks(a, b, -1)).toEqual(a);
    expect(blendLooks(a, b, 2)).toEqual(b);
    expect(blendLooks(a, b, Number.NaN)).toEqual(a);
  });
});

describe('transitionProgress', () => {
  it('runs from 0 to 1 over the duration', () => {
    expect(transitionProgress(1000, 1000, 1500)).toBe(0);
    expect(transitionProgress(1000, 1750, 1500)).toBeCloseTo(0.5);
    expect(transitionProgress(1000, 2500, 1500)).toBe(1);
    expect(transitionProgress(1000, 9000, 1500)).toBe(1);
  });

  it('is instant with no duration (reduced motion) and safe with odd input', () => {
    expect(transitionProgress(1000, 1000, 0)).toBe(1);
    expect(transitionProgress(1000, 900, 1500)).toBe(0);
    expect(transitionProgress(Number.NaN, 1000, 1500)).toBe(1);
  });
});

describe('grading', () => {
  const identity: Grade = { multiply: [255, 255, 255], haze: [0, 0, 0], amount: 0 };

  it('leaves every value alone for the identity grade', () => {
    const lut = buildGrade(identity);
    for (let v = 0; v < 256; v++) {
      expect(lut[v]).toBe(v);
      expect(lut[256 + v]).toBe(v);
      expect(lut[512 + v]).toBe(v);
    }
  });

  it('multiplies each channel and then blends toward the haze', () => {
    const lut = buildGrade({ multiply: [128, 255, 0], haze: [100, 100, 100], amount: 0.5 });
    expect(lut[200]).toBe(Math.round(200 * (128 / 255) * 0.5 + 50)); // red
    expect(lut[256 + 200]).toBe(150); // green: 200 * 1 * 0.5 + 50
    expect(lut[512 + 200]).toBe(50); // blue: multiplied to 0, then half haze
  });

  it('turns everything into the haze at full amount', () => {
    const lut = buildGrade({ multiply: [255, 255, 255], haze: [10, 20, 30], amount: 1 });
    expect(lut[0]).toBe(10);
    expect(lut[255]).toBe(10);
    expect(lut[256 + 77]).toBe(20);
    expect(lut[512 + 200]).toBe(30);
  });

  it('applies to colour channels only, never alpha', () => {
    const lut = buildGrade({ multiply: [0, 0, 0], haze: [0, 0, 0], amount: 0 });
    const pixels = new Uint8ClampedArray([200, 150, 100, 255, 10, 20, 30, 128]);
    applyGrade(pixels, lut);
    expect([...pixels]).toEqual([0, 0, 0, 255, 0, 0, 0, 128]);
  });

  it('rejects a table of the wrong size', () => {
    expect(() => applyGrade(new Uint8ClampedArray(4), new Uint8Array(10))).toThrow(RangeError);
  });

  it('knows when a grade changes nothing', () => {
    expect(isIdentityGrade(identity)).toBe(true);
    expect(isIdentityGrade({ ...identity, amount: 0.1 })).toBe(false);
    expect(isIdentityGrade({ ...identity, multiply: [255, 254, 255] })).toBe(false);
  });
});
