import { describe, expect, it } from 'vitest';
import { seededRandom } from '../src/random';

describe('seededRandom', () => {
  it('repeats the same numbers for the same seed', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });

  it('gives different numbers for different seeds', () => {
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });

  it('stays from 0 up to, but not including, 1', () => {
    const random = seededRandom(7);
    for (let i = 0; i < 10_000; i++) {
      const n = random();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it('spreads its numbers out', () => {
    const random = seededRandom(3);
    let low = 0;
    for (let i = 0; i < 10_000; i++) if (random() < 0.5) low++;
    expect(low).toBeGreaterThan(4_800);
    expect(low).toBeLessThan(5_200);
  });
});