import { describe, expect, it } from 'vitest';
import {
  chooseKoiColour,
  chooseWaterColour,
  koiColours,
  noChoices,
  parseChoices,
  weatherLook,
} from '../src/choices';
import { FAMILY_COLOURS, KOI_FAMILIES } from '../src/families';
import { WEATHER_LOOKS, WEATHERS } from '../src/weather';

describe('without any picks', () => {
  it("uses the pond's own colours", () => {
    for (const family of KOI_FAMILIES) expect(koiColours(noChoices(), family)).toEqual(FAMILY_COLOURS[family]);
    for (const weather of WEATHERS) expect(weatherLook(noChoices(), weather)).toEqual(WEATHER_LOOKS[weather]);
  });
});

describe('picking colours', () => {
  it('changes one part of one koi family and nothing else', () => {
    const usual = structuredClone(FAMILY_COLOURS.sanke);
    const choices = chooseKoiColour(noChoices(), 'sanke', 'accent', '#0102ff');
    expect(koiColours(choices, 'sanke')).toEqual({ ...usual, accent: [1, 2, 255] });
    expect(koiColours(choices, 'kohaku')).toEqual(FAMILY_COLOURS.kohaku);
    expect(FAMILY_COLOURS.sanke).toEqual(usual);
  });

  it('changes the water of one weather and nothing else', () => {
    const choices = chooseWaterColour(noChoices(), 'mist', 'deep', '#000010');
    const { water, light, grade } = weatherLook(choices, 'mist');
    expect(water).toEqual({ ...WEATHER_LOOKS.mist.water, deep: [0, 0, 16] });
    expect({ light, grade }).toEqual({ light: WEATHER_LOOKS.mist.light, grade: WEATHER_LOOKS.mist.grade });
    expect(weatherLook(choices, 'sunny')).toEqual(WEATHER_LOOKS.sunny);
  });

  it('keeps earlier picks, and leaves the old choices as they were', () => {
    const first = chooseKoiColour(noChoices(), 'ogon', 'body', '#111111');
    const second = chooseWaterColour(chooseKoiColour(first, 'ogon', 'fins', '#222222'), 'sunny', 'deep', '#333333');
    expect(second).toEqual({
      koi: { ogon: { body: '#111111', fins: '#222222' } },
      water: { sunny: { deep: '#333333' } },
    });
    expect(first).toEqual({ koi: { ogon: { body: '#111111' } }, water: {} });
  });
});

describe('parseChoices', () => {
  it('reads back what was saved', () => {
    const choices = chooseWaterColour(
      chooseKoiColour(noChoices(), 'asagi', 'body', '#abcdef'),
      'deep-clear',
      'shallow',
      '#123456',
    );
    expect(parseChoices(JSON.parse(JSON.stringify(choices)))).toEqual(choices);
  });

  it('keeps the good colours and drops everything else', () => {
    const saved = {
      koi: { ogon: { body: '#ABCDEF', fins: 'red', tail: '#111111' }, shark: { body: '#111111' }, asagi: 5 },
      water: { mist: { deep: 12 }, sunny: null, sunset: { shallow: '#010203' } },
    };
    expect(parseChoices(saved)).toEqual({
      koi: { ogon: { body: '#abcdef' } },
      water: { sunset: { shallow: '#010203' } },
    });
  });

  it('gives no picks for anything that is not saved choices', () => {
    for (const saved of [undefined, null, 'text', 5, [], {}, { koi: 'x', water: [] }]) {
      expect(parseChoices(saved)).toEqual(noChoices());
    }
  });
});
