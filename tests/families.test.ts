import { describe, expect, it } from 'vitest';
import { createLook, FAMILY_COLOURS, FAMILY_NAMES, hasMarkings, KOI_FAMILIES, pickFamily, type KoiFamily } from '../src/families';
import { KOI_POINTS } from '../src/koi';
import { seededRandom } from '../src/random';

describe('FAMILY_COLOURS', () => {
  it('has whole-number colours for every family', () => {
    for (const family of KOI_FAMILIES) {
      for (const colour of Object.values(FAMILY_COLOURS[family])) {
        expect(colour).toHaveLength(3);
        for (const channel of colour) {
          expect(Number.isInteger(channel)).toBe(true);
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
      }
    }
  });
});

describe('pickFamily', () => {
  it('only picks known families, and picks every one of them', () => {
    const random = seededRandom(1);
    const counts = new Map<KoiFamily, number>();
    for (let i = 0; i < 2_000; i++) {
      const family = pickFamily(random);
      expect(KOI_FAMILIES).toContain(family);
      counts.set(family, (counts.get(family) ?? 0) + 1);
    }
    expect(counts.size).toBe(KOI_FAMILIES.length);
  });

  it('picks kohaku most often', () => {
    const random = seededRandom(2);
    const counts = new Map<KoiFamily, number>();
    for (let i = 0; i < 4_000; i++) {
      const family = pickFamily(random);
      counts.set(family, (counts.get(family) ?? 0) + 1);
    }
    const kohaku = counts.get('kohaku') ?? 0;
    for (const family of KOI_FAMILIES) {
      if (family !== 'kohaku') expect(kohaku).toBeGreaterThan(counts.get(family) ?? 0);
    }
  });

  it('picks the first and last families at the ends of the range', () => {
    expect(pickFamily(() => 0)).toBe(KOI_FAMILIES[0]);
    expect(pickFamily(() => 0.999999)).toBe(KOI_FAMILIES[KOI_FAMILIES.length - 1]);
  });
});

describe('createLook', () => {
  it('is the same pattern for the same seed', () => {
    expect(createLook(seededRandom(3), 'sanke')).toEqual(createLook(seededRandom(3), 'sanke'));
  });

  it('keeps every patch on the body, off the tail, and in range', () => {
    const random = seededRandom(4);
    for (const family of KOI_FAMILIES) {
      for (let n = 0; n < 50; n++) {
        const look = createLook(random, family);
        expect(look.family).toBe(family);
        for (const spot of look.spots) {
          expect(Number.isInteger(spot.at)).toBe(true);
          expect(spot.at).toBeGreaterThanOrEqual(0);
          expect(spot.at).toBeLessThanOrEqual(KOI_POINTS - 3);
          expect(Math.abs(spot.side)).toBeLessThanOrEqual(1);
          expect(spot.radius).toBeGreaterThan(0);
          expect(spot.radius).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('gives kohaku and ogon no markings, and sanke, showa and asagi some', () => {
    const random = seededRandom(5);
    for (let n = 0; n < 30; n++) {
      const kinds = (family: KoiFamily) => createLook(random, family).spots.map((s) => s.kind);
      expect(kinds('kohaku')).not.toContain('marking');
      expect(kinds('ogon')).not.toContain('marking');
      expect(kinds('sanke')).toContain('marking');
      expect(kinds('showa')).toContain('marking');
      expect(kinds('asagi')).toContain('marking');
    }
  });

  it('always has at least one accent patch, painted before the markings', () => {
    const random = seededRandom(6);
    for (const family of KOI_FAMILIES) {
      const kinds = createLook(random, family).spots.map((s) => s.kind);
      expect(kinds[0]).toBe('accent');
      const firstMarking = kinds.indexOf('marking');
      if (firstMarking !== -1) expect(kinds.slice(firstMarking).every((k) => k === 'marking')).toBe(true);
    }
  });
});

describe('family details for the settings', () => {
  it('names every family', () => {
    for (const family of KOI_FAMILIES) expect(FAMILY_NAMES[family].length).toBeGreaterThan(0);
  });

  it('says which families have markings, matching the patterns they get', () => {
    const random = seededRandom(8);
    for (const family of KOI_FAMILIES) {
      const kinds = createLook(random, family).spots.map((s) => s.kind);
      expect(hasMarkings(family)).toBe(kinds.includes('marking'));
    }
  });
});
