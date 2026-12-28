import { describe, expect, it } from 'vitest';
import { seededRandom } from '../src/random';
import { LOOP_SECONDS, PEAK, rainLoop, soundLevels, waterLoop } from '../src/sound';

// Lower than real audio, to keep the tests quick.
const RATE = 16_000;
const loops = { water: waterLoop(RATE, seededRandom(1)), rain: rainLoop(RATE, seededRandom(1)) };

/** Average loudness of part of a loop. */
function loudness(samples: Float32Array, from = 0, to = samples.length): number {
  let total = 0;
  for (let i = from; i < to; i++) total += samples[i] * samples[i];
  return Math.sqrt(total / (to - from));
}

/** How often the sound swings across zero, per second; higher for a brighter sound. */
function crossings(samples: Float32Array): number {
  let count = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 !== samples[i] < 0) count++;
  return count / (samples.length / RATE);
}

describe('soundLevels', () => {
  it('is silent when the sound is off, rain or not', () => {
    expect(soundLevels(false, false)).toEqual({ water: 0, rain: 0 });
    expect(soundLevels(false, true)).toEqual({ water: 0, rain: 0 });
  });

  it('plays rain only while it rains, over quieter water', () => {
    expect(soundLevels(true, false).rain).toBe(0);
    expect(soundLevels(true, true).rain).toBeGreaterThan(0);
    expect(soundLevels(true, true).water).toBeLessThan(soundLevels(true, false).water);
  });

  it('never gets loud enough to distort, even with both sounds at their peak', () => {
    for (const raining of [true, false]) {
      const { water, rain } = soundLevels(true, raining);
      expect((water + rain) * PEAK).toBeLessThan(1);
    }
  });
});

describe('sound loops', () => {
  it('have the right length and peak, with no broken samples', () => {
    for (const samples of Object.values(loops)) {
      expect(samples.length).toBe(RATE * LOOP_SECONDS);
      let loudest = 0;
      for (const s of samples) loudest = Math.max(loudest, Math.abs(s));
      expect(loudest).toBeCloseTo(PEAK, 3); // NaN would fail this too
    }
  });

  it('repeat without a click', () => {
    for (const samples of Object.values(loops)) {
      let biggestStep = 0;
      for (let i = 1; i < samples.length; i++) {
        biggestStep = Math.max(biggestStep, Math.abs(samples[i] - samples[i - 1]));
      }
      expect(Math.abs(samples[0] - samples[samples.length - 1])).toBeLessThanOrEqual(biggestStep);
    }
  });

  it('are as loud around the join as elsewhere, so it does not stand out', () => {
    // Rain is steady, so any dip or bump would come from the join.
    const whole = loudness(loops.rain);
    for (let i = 0; i < 4; i++) {
      const from = Math.round((i / 4) * 0.5 * RATE);
      const part = loudness(loops.rain, from, from + Math.round(0.125 * RATE));
      expect(part).toBeGreaterThan(whole * 0.6);
      expect(part).toBeLessThan(whole * 1.6);
    }
  });

  it('sound different: water is low and rain is bright', () => {
    expect(crossings(loops.rain)).toBeGreaterThan(crossings(loops.water) * 2);
  });

  it('are the same for the same seed', () => {
    expect(waterLoop(RATE, seededRandom(1))).toEqual(loops.water);
  });
});
