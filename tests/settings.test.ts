import { describe, expect, it } from 'vitest';
import { DEFAULT_KOI, MAX_KOI } from '../src/controls';
import { DEFAULT_AMOUNTS } from '../src/garden';
import {
  canSave,
  clampPlant,
  defaultSettings,
  loadSettings,
  parseSettings,
  PLANT_RANGES,
  saveSettings,
  STORAGE_KEY,
  type Settings,
  type SettingsStore,
} from '../src/settings';

const custom: Settings = {
  koi: 21,
  weather: 'moonlight',
  rain: true,
  plants: { pads: 4, flowers: 1, duckweed: 200 },
  colours: { koi: { ogon: { body: '#112233' } }, water: { mist: { deep: '#445566' } } },
};

/** A stand-in for localStorage. */
function fakeStore(): SettingsStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe('defaultSettings', () => {
  it('gives a new object each time, so changing one never changes the defaults', () => {
    defaultSettings().plants.pads = 99;
    expect(defaultSettings().plants).toEqual(DEFAULT_AMOUNTS);
  });

  it('starts on amounts the sliders can show', () => {
    expect(clampPlant('pads', DEFAULT_AMOUNTS.pads)).toBe(DEFAULT_AMOUNTS.pads);
    expect(clampPlant('flowers', DEFAULT_AMOUNTS.flowers)).toBe(DEFAULT_AMOUNTS.flowers);
    expect(clampPlant('duckweed', DEFAULT_AMOUNTS.duckweed)).toBe(DEFAULT_AMOUNTS.duckweed);
  });
});

describe('clampPlant', () => {
  it('keeps amounts in range and on a step', () => {
    expect(clampPlant('pads', -3)).toBe(0);
    expect(clampPlant('pads', 500)).toBe(PLANT_RANGES.pads.max);
    expect(clampPlant('pads', 4.4)).toBe(4);
    expect(clampPlant('duckweed', 47)).toBe(40);
    expect(clampPlant('duckweed', Number.NaN)).toBe(DEFAULT_AMOUNTS.duckweed);
  });
});

describe('parseSettings', () => {
  it('reads back what was saved', () => {
    expect(parseSettings(JSON.stringify(custom))).toEqual(custom);
  });

  it('falls back to the defaults for anything that is not saved settings', () => {
    for (const text of [null, '', 'not json', 'null', '7', '"text"', '[]', '{}', '{"plants":null}']) {
      expect(parseSettings(text)).toEqual(defaultSettings());
    }
  });

  it('replaces only the bad fields', () => {
    const text = '{"koi":"many","weather":"snow","rain":true,"plants":{"pads":4,"flowers":"x"}}';
    expect(parseSettings(text)).toEqual({
      koi: DEFAULT_KOI,
      weather: 'sunny',
      rain: true,
      plants: { ...DEFAULT_AMOUNTS, pads: 4 },
      colours: { koi: {}, water: {} },
    });
  });

  it('pulls amounts back into range, so an edited save cannot flood the pond', () => {
    const text = '{"koi":1e9,"plants":{"pads":1e9,"flowers":-5,"duckweed":1e999}}';
    const settings = parseSettings(text);
    expect(settings.koi).toBe(MAX_KOI);
    expect(settings.plants).toEqual({ pads: 20, flowers: 0, duckweed: DEFAULT_AMOUNTS.duckweed });
  });
});

describe('loadSettings and saveSettings', () => {
  it('round-trips through storage', () => {
    const store = fakeStore();
    expect(loadSettings(() => store)).toEqual(defaultSettings());
    expect(saveSettings(() => store, custom)).toBe(true);
    expect(store.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadSettings(() => store)).toEqual(custom);
  });

  it('copes with blocked storage', () => {
    const blocked = (): SettingsStore => {
      throw new Error('blocked');
    };
    expect(loadSettings(blocked)).toEqual(defaultSettings());
    expect(saveSettings(blocked, custom)).toBe(false);
    expect(canSave(blocked)).toBe(false);
  });

  it('checks that saving works without changing what is saved', () => {
    const store = fakeStore();
    saveSettings(() => store, custom);
    expect(canSave(() => store)).toBe(true);
    expect(loadSettings(() => store)).toEqual(custom);
    expect(store.getItem(`${STORAGE_KEY}:test`)).toBeNull();
  });

  it('notices storage that can be read but not written', () => {
    const full: SettingsStore = {
      ...fakeStore(),
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(canSave(() => full)).toBe(false);
  });
});
