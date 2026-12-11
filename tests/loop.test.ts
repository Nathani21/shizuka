import { describe, expect, it } from 'vitest';
import { frameSeconds, MAX_STEP_SECONDS } from '../src/loop';

describe('frameSeconds', () => {
  it('converts milliseconds to seconds', () => {
    expect(frameSeconds(1000, 1016)).toBeCloseTo(0.016);
  });

  it('caps long gaps, such as returning to a background tab', () => {
    expect(frameSeconds(0, 5000)).toBe(MAX_STEP_SECONDS);
    expect(frameSeconds(0, 5000, 0.25)).toBe(0.25);
  });

  it('returns 0 when time did not move forward', () => {
    expect(frameSeconds(1000, 1000)).toBe(0);
    expect(frameSeconds(1000, 900)).toBe(0);
  });

  it('returns 0 for missing timestamps', () => {
    expect(frameSeconds(Number.NaN, 1000)).toBe(0);
    expect(frameSeconds(0, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
