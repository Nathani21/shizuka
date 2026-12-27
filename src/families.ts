import { hexToRgb, type Rgb } from './color';
import { KOI_POINTS } from './koi';
import type { Random } from './random';

/** The koi varieties in the pond. */
export const KOI_FAMILIES = ['kohaku', 'sanke', 'showa', 'ogon', 'asagi'] as const;
export type KoiFamily = (typeof KOI_FAMILIES)[number];

/** Names shown in the settings. A Record, so a new family without a name fails the build. */
export const FAMILY_NAMES: Record<KoiFamily, string> = {
  kohaku: 'Kohaku',
  sanke: 'Sanke',
  showa: 'Showa',
  ogon: 'Ogon',
  asagi: 'Asagi',
};

export interface KoiColours {
  /** Main body colour. */
  body: Rgb;
  /** Large patches (the red of a kohaku). */
  accent: Rgb;
  /** Small dark or light markings drawn over the patches. */
  marking: Rgb;
  /** Side fins and tail. */
  fins: Rgb;
}

/** Colours for each family. A Record, so adding a family without colours fails the build. */
export const FAMILY_COLOURS: Record<KoiFamily, KoiColours> = {
  kohaku: { body: hexToRgb('#f4efe4'), accent: hexToRgb('#d8402e'), marking: hexToRgb('#d8402e'), fins: hexToRgb('#e2dacb') },
  sanke: { body: hexToRgb('#f4efe4'), accent: hexToRgb('#d8402e'), marking: hexToRgb('#1d1d22'), fins: hexToRgb('#e2dacb') },
  showa: { body: hexToRgb('#25252b'), accent: hexToRgb('#d8402e'), marking: hexToRgb('#f4efe4'), fins: hexToRgb('#3a3a40') },
  ogon: { body: hexToRgb('#e3b04a'), accent: hexToRgb('#f6d98a'), marking: hexToRgb('#c48f2c'), fins: hexToRgb('#d39d38') },
  asagi: { body: hexToRgb('#7393aa'), accent: hexToRgb('#d9612f'), marking: hexToRgb('#55728a'), fins: hexToRgb('#d9774a') },
};

/** How often each family turns up, relative to the others. */
const FAMILY_WEIGHTS: Record<KoiFamily, number> = { kohaku: 4, sanke: 3, showa: 2, ogon: 2, asagi: 2 };

/** One patch on a koi's back. */
export interface Spot {
  /** Which body point it sits on, from 0 (head); always a whole number. */
  at: number;
  /** Sideways position from -1 (one edge) to 1 (the other); 0 is the spine. */
  side: number;
  /** Size as a share of the body's half-width there, from 0 to 1. */
  radius: number;
  kind: 'accent' | 'marking';
}

export interface KoiLook {
  family: KoiFamily;
  /** Accent patches first, then markings, in the order they are painted. */
  spots: Spot[];
}

/** How many patches of each kind a family gets, and how big they are. */
interface PatternRule {
  accents: [min: number, max: number];
  accentSize: [min: number, max: number];
  markings: [min: number, max: number];
  markingSize: [min: number, max: number];
  /** Keep patches on the spine (ogon highlights, asagi's back). */
  spine: boolean;
}

const PATTERNS: Record<KoiFamily, PatternRule> = {
  kohaku: { accents: [2, 4], accentSize: [0.6, 0.95], markings: [0, 0], markingSize: [0, 0], spine: false },
  sanke: { accents: [2, 3], accentSize: [0.55, 0.9], markings: [2, 4], markingSize: [0.3, 0.5], spine: false },
  showa: { accents: [2, 3], accentSize: [0.6, 0.9], markings: [2, 3], markingSize: [0.4, 0.65], spine: false },
  ogon: { accents: [1, 2], accentSize: [0.35, 0.55], markings: [0, 0], markingSize: [0, 0], spine: true },
  asagi: { accents: [1, 2], accentSize: [0.5, 0.8], markings: [3, 5], markingSize: [0.25, 0.4], spine: true },
};

/** Whether a family ever has markings, so their colour matters. */
export function hasMarkings(family: KoiFamily): boolean {
  return PATTERNS[family].markings[1] > 0;
}

function between(random: Random, [min, max]: [number, number]): number {
  return min + random() * (max - min);
}

function countBetween(random: Random, [min, max]: [number, number]): number {
  return min + Math.floor(random() * (max - min + 1));
}

/** Picks a family at random, weighted so kohaku are the most common. */
export function pickFamily(random: Random): KoiFamily {
  let total = 0;
  for (const family of KOI_FAMILIES) total += FAMILY_WEIGHTS[family];
  let roll = random() * total;
  for (const family of KOI_FAMILIES) {
    roll -= FAMILY_WEIGHTS[family];
    if (roll < 0) return family;
  }
  return KOI_FAMILIES[KOI_FAMILIES.length - 1];
}

/** Makes a koi's pattern: random patches that follow its family's rules. */
export function createLook(random: Random, family: KoiFamily): KoiLook {
  const rule = PATTERNS[family];
  const spots: Spot[] = [];
  const lastPoint = KOI_POINTS - 1;

  const add = (kind: Spot['kind'], count: number, size: [number, number]): void => {
    for (let n = 0; n < count; n++) {
      spots.push({
        // Patches stay off the thin tail, where they would be a pixel or two.
        at: Math.floor(random() * (lastPoint - 1)),
        side: rule.spine ? (random() - 0.5) * 0.4 : random() * 2 - 1,
        radius: between(random, size),
        kind,
      });
    }
  };

  add('accent', countBetween(random, rule.accents), rule.accentSize);
  add('marking', countBetween(random, rule.markings), rule.markingSize);
  return { family, spots };
}
