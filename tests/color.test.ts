import { describe, expect, it } from 'vitest';
import { hexToRgb, mixRgb } from '../src/color';

describe('hexToRgb', () => {
  it('reads #rrggbb in either case', () => {
    expect(hexToRgb('#123f31')).toEqual([18, 63, 49]);
    expect(hexToRgb('#FFFFFF')).toEqual([255, 255, 255]);
  });

  it('rejects anything else', () => {
    expect(() => hexToRgb('123f31')).toThrow(RangeError);
    expect(() => hexToRgb('#fff')).toThrow(RangeError);
    expect(() => hexToRgb('#12345g')).toThrow(RangeError);
  });
});

describe('mixRgb', () => {
  const black = [0, 0, 0] as const;
  const white = [255, 255, 255] as const;

  it('returns the ends at 0 and 1', () => {
    expect(mixRgb(black, white, 0)).toEqual([0, 0, 0]);
    expect(mixRgb(black, white, 1)).toEqual([255, 255, 255]);
  });

  it('rounds to whole channel values', () => {
    expect(mixRgb(black, white, 0.5)).toEqual([128, 128, 128]);
  });

  it('clamps t and treats NaN as 0', () => {
    expect(mixRgb(black, white, -1)).toEqual([0, 0, 0]);
    expect(mixRgb(black, white, 2)).toEqual([255, 255, 255]);
    expect(mixRgb(black, white, Number.NaN)).toEqual([0, 0, 0]);
  });
});
