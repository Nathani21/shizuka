import { hexToRgb, parseHex } from './color';
import { FAMILY_COLOURS, KOI_FAMILIES, type KoiColours, type KoiFamily } from './families';
import { WEATHER_LOOKS, WEATHERS, type Weather, type WeatherLook } from './weather';

/** Parts of a koi a visitor can colour. */
export const KOI_PARTS = ['body', 'accent', 'marking', 'fins'] as const satisfies readonly (keyof KoiColours)[];
export type KoiPart = (typeof KOI_PARTS)[number];

/** Parts of the water a visitor can colour. */
export const WATER_PARTS = ['deep', 'shallow'] as const;
export type WaterPart = (typeof WATER_PARTS)[number];

/**
 * The colours a visitor picked, as `#rrggbb`. Only picked ones are kept, so
 * everything else still follows the pond's own colours.
 */
export interface ColourChoices {
  koi: Partial<Record<KoiFamily, Partial<Record<KoiPart, string>>>>;
  water: Partial<Record<Weather, Partial<Record<WaterPart, string>>>>;
}

export function noChoices(): ColourChoices {
  return { koi: {}, water: {} };
}

/** The choices with one koi colour changed. */
export function chooseKoiColour(choices: ColourChoices, family: KoiFamily, part: KoiPart, hex: string): ColourChoices {
  return { ...choices, koi: { ...choices.koi, [family]: { ...choices.koi[family], [part]: hex } } };
}

/** The choices with one water colour changed, for one weather. */
export function chooseWaterColour(choices: ColourChoices, weather: Weather, part: WaterPart, hex: string): ColourChoices {
  return { ...choices, water: { ...choices.water, [weather]: { ...choices.water[weather], [part]: hex } } };
}

/** A family's colours, with the visitor's picks over the usual ones. */
export function koiColours(choices: ColourChoices, family: KoiFamily): KoiColours {
  const colours = { ...FAMILY_COLOURS[family] };
  for (const part of KOI_PARTS) {
    const hex = choices.koi[family]?.[part];
    if (hex) colours[part] = hexToRgb(hex);
  }
  return colours;
}

/** A weather's look, with the visitor's picks over its usual water colours. */
export function weatherLook(choices: ColourChoices, weather: Weather): WeatherLook {
  const usual = WEATHER_LOOKS[weather];
  const water = { ...usual.water };
  for (const part of WATER_PARTS) {
    const hex = choices.water[weather]?.[part];
    if (hex) water[part] = hexToRgb(hex);
  }
  return { ...usual, water };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Reads one group of saved colours, keeping only known names with real colours. */
function parseGroup<Name extends string, Part extends string>(
  saved: unknown,
  names: readonly Name[],
  parts: readonly Part[],
): Partial<Record<Name, Partial<Record<Part, string>>>> {
  const group: Partial<Record<Name, Partial<Record<Part, string>>>> = {};
  if (!isObject(saved)) return group;
  for (const name of names) {
    const savedParts = saved[name];
    if (!isObject(savedParts)) continue;
    const picked: Partial<Record<Part, string>> = {};
    for (const part of parts) {
      const hex = parseHex(savedParts[part]);
      if (hex) picked[part] = hex;
    }
    if (Object.keys(picked).length > 0) group[name] = picked;
  }
  return group;
}

/** Reads saved choices, dropping anything that isn't a colour for something in the pond. */
export function parseChoices(saved: unknown): ColourChoices {
  if (!isObject(saved)) return noChoices();
  return {
    koi: parseGroup(saved.koi, KOI_FAMILIES, KOI_PARTS),
    water: parseGroup(saved.water, WEATHERS, WATER_PARTS),
  };
}
