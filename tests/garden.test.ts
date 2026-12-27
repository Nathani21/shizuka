import { describe, expect, it } from 'vitest';
import { createGarden, DEFAULT_AMOUNTS, PAD_GAP, type Garden, type GardenAmounts } from '../src/garden';
import type { Bounds } from '../src/koi';
import { seededRandom } from '../src/random';
import { PLANT_RANGES } from '../src/settings';

const pond: Bounds = { width: 320, height: 180 };

function gardens(count: number, bounds: Bounds = pond): Garden[] {
  return Array.from({ length: count }, (_, seed) => createGarden(seededRandom(seed), bounds));
}

describe('createGarden', () => {
  it('gives the same garden for the same seed and size', () => {
    expect(createGarden(seededRandom(8), pond)).toEqual(createGarden(seededRandom(8), pond));
  });

  it('never lets two pads overlap', () => {
    for (const { pads } of gardens(50)) {
      for (let i = 0; i < pads.length; i++) {
        for (let j = i + 1; j < pads.length; j++) {
          const gap = Math.hypot(pads[i].x - pads[j].x, pads[i].y - pads[j].y) - pads[i].radius - pads[j].radius;
          expect(gap).toBeGreaterThanOrEqual(PAD_GAP - 1e-9);
        }
      }
    }
  });

  it('keeps every pad centre and every speck on screen', () => {
    for (const { pads, duckweed } of gardens(50)) {
      for (const pad of pads) {
        expect(pad.x).toBeGreaterThanOrEqual(0);
        expect(pad.x).toBeLessThanOrEqual(pond.width);
        expect(pad.y).toBeGreaterThanOrEqual(0);
        expect(pad.y).toBeLessThanOrEqual(pond.height);
      }
      for (const speck of duckweed) {
        expect(Number.isInteger(speck.x) && Number.isInteger(speck.y)).toBe(true);
        expect(speck.x).toBeGreaterThanOrEqual(0);
        expect(speck.x).toBeLessThan(pond.width);
        expect(speck.y).toBeGreaterThanOrEqual(0);
        expect(speck.y).toBeLessThan(pond.height);
      }
    }
  });

  it('places most pads near the edges, leaving the middle open', () => {
    let nearEdge = 0;
    let total = 0;
    for (const { pads } of gardens(50)) {
      for (const pad of pads) {
        const edge = Math.min(pad.x, pond.width - pad.x, pad.y, pond.height - pad.y);
        if (edge < pond.height * 0.3) nearEdge++;
        total++;
      }
    }
    expect(nearEdge / total).toBeGreaterThan(0.7);
  });

  it('usually fits all the pads asked for', () => {
    const counts = gardens(50).map((g) => g.pads.length);
    const average = counts.reduce((a, b) => a + b, 0) / counts.length;
    expect(Math.max(...counts)).toBeLessThanOrEqual(DEFAULT_AMOUNTS.pads);
    expect(average).toBeGreaterThan(DEFAULT_AMOUNTS.pads * 0.8);
  });

  it('puts one flower on each of the first pads, within the pad', () => {
    for (const { pads } of gardens(30)) {
      const flowered = Math.min(DEFAULT_AMOUNTS.flowers, pads.length);
      pads.forEach((pad, i) => {
        expect(pad.flower !== null).toBe(i < flowered);
        if (!pad.flower) return;
        expect(Math.hypot(pad.flower.dx, pad.flower.dy)).toBeLessThanOrEqual(pad.radius * 0.3);
        expect([5, 6]).toContain(pad.flower.petals);
      });
    }
  });

  it('places exactly the duckweed asked for, each on its own pixel', () => {
    for (const { duckweed } of gardens(50)) {
      expect(duckweed).toHaveLength(DEFAULT_AMOUNTS.duckweed);
      const pixels = new Set(duckweed.map((s) => s.y * pond.width + s.x));
      expect(pixels.size).toBe(DEFAULT_AMOUNTS.duckweed);
    }
  });

  it('gives up on duckweed that keeps landing off a tiny pond, without hanging', () => {
    const tiny = createGarden(seededRandom(3), { width: 4, height: 3 }, { pads: 0, flowers: 0, duckweed: 50 });
    expect(tiny.duckweed.length).toBeLessThanOrEqual(50);
  });

  it('moves nothing else when the amount of one plant changes', () => {
    for (let seed = 0; seed < 20; seed++) {
      const make = (amounts: Partial<GardenAmounts>) =>
        createGarden(seededRandom(seed), pond, { ...DEFAULT_AMOUNTS, ...amounts });
      const few = make({ pads: 5 });
      const many = make({ pads: 15 });
      expect(many.pads.slice(0, few.pads.length)).toEqual(few.pads);
      expect(many.duckweed).toEqual(few.duckweed);
      const plain = make({ flowers: 2 }).pads.map((p) => p.flower);
      const bloom = make({ flowers: 6 }).pads.map((p) => p.flower);
      expect(bloom.slice(0, 2)).toEqual(plain.slice(0, 2));
      const sparse = make({ duckweed: 40 });
      const thick = make({ duckweed: 200 });
      expect(thick.duckweed.slice(0, 40)).toEqual(sparse.duckweed);
      expect(thick.pads).toEqual(sparse.pads);
    }
  });

  it('keeps getting fuller up to the most pads the settings allow', () => {
    const average = (pads: number): number => {
      let total = 0;
      for (let seed = 0; seed < 50; seed++) {
        total += createGarden(seededRandom(seed), pond, { ...DEFAULT_AMOUNTS, pads }).pads.length;
      }
      return total / 50;
    };
    const most = PLANT_RANGES.pads.max;
    expect(average(most)).toBeGreaterThan(most * 0.85);
    expect(average(most)).toBeGreaterThan(average(15));
  });

  it('grows nothing when asked for nothing', () => {
    const empty = createGarden(seededRandom(1), pond, { pads: 0, flowers: 3, duckweed: 0 });
    expect(empty).toEqual({ pads: [], duckweed: [] });
  });

  it('fits fewer pads into a tiny pond without hanging', () => {
    const tiny = createGarden(seededRandom(2), { width: 20, height: 12 });
    expect(tiny.pads.length).toBeLessThan(DEFAULT_AMOUNTS.pads);
  });
});
