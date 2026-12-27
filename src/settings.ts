import { noChoices, parseChoices, type ColourChoices } from './choices';
import { clampKoiCount, DEFAULT_KOI } from './controls';
import { DEFAULT_AMOUNTS, type GardenAmounts } from './garden';
import { parseWeather, type Weather } from './weather';

/** Everything the pond remembers between visits, on this device only. */
export interface Settings {
  koi: number;
  weather: Weather;
  rain: boolean;
  plants: GardenAmounts;
  colours: ColourChoices;
}

export const STORAGE_KEY = 'shizuka:settings';

/** Slider range for each plant. A Record, so a new plant without a range fails the build. */
export const PLANT_RANGES: Record<keyof GardenAmounts, { min: number; max: number; step: number }> = {
  pads: { min: 0, max: 20, step: 1 },
  flowers: { min: 0, max: 8, step: 1 },
  duckweed: { min: 0, max: 300, step: 20 },
};

/** The pond as a first-time visitor sees it. A new object each time, so changing it is safe. */
export function defaultSettings(): Settings {
  return { koi: DEFAULT_KOI, weather: 'sunny', rain: false, plants: { ...DEFAULT_AMOUNTS }, colours: noChoices() };
}

/** Keeps a plant amount in its slider's range and on one of its steps. */
export function clampPlant(plant: keyof GardenAmounts, amount: number): number {
  if (!Number.isFinite(amount)) return DEFAULT_AMOUNTS[plant];
  const { min, max, step } = PLANT_RANGES[plant];
  return Math.min(max, Math.max(min, min + Math.round((amount - min) / step) * step));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Reads saved settings. Storage can hold anything (an old version, a hand
 * edit), so every field is checked, and a bad one falls back to its default
 * without losing the rest.
 */
export function parseSettings(text: string | null): Settings {
  const settings = defaultSettings();
  if (text === null) return settings;
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return settings;
  }
  if (!isObject(saved)) return settings;

  if (typeof saved.koi === 'number') settings.koi = clampKoiCount(saved.koi);
  if (typeof saved.weather === 'string') settings.weather = parseWeather(saved.weather) ?? settings.weather;
  if (typeof saved.rain === 'boolean') settings.rain = saved.rain;
  if (isObject(saved.plants)) {
    for (const plant of Object.keys(PLANT_RANGES) as (keyof GardenAmounts)[]) {
      const amount = saved.plants[plant];
      if (typeof amount === 'number') settings.plants[plant] = clampPlant(plant, amount);
    }
  }
  settings.colours = parseChoices(saved.colours);
  return settings;
}

/** The part of localStorage this uses, so tests can pass their own. */
export type SettingsStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Loads the settings, or the defaults if storage is blocked. Takes a function
 * because in some browsers just touching `window.localStorage` throws.
 */
export function loadSettings(store: () => SettingsStore): Settings {
  try {
    return parseSettings(store().getItem(STORAGE_KEY));
  } catch {
    return defaultSettings();
  }
}

/** Saves the settings. False if the browser refused (blocked or full storage). */
export function saveSettings(store: () => SettingsStore, settings: Settings): boolean {
  try {
    store().setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether saving works in this browser, without touching the saved settings:
 * another tab may have changed them since this one loaded.
 */
export function canSave(store: () => SettingsStore): boolean {
  const key = `${STORAGE_KEY}:test`;
  try {
    store().setItem(key, '1');
    store().removeItem(key);
    return true;
  } catch {
    return false;
  }
}
