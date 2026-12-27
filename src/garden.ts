import type { Bounds } from './koi';
import { seededRandom, type Random } from './random';

/** A lotus flower sitting on a lily pad. */
export interface Flower {
  /** Petals around the middle. */
  petals: number;
  /** Turn of the whole flower, in radians. */
  turn: number;
  /** Offset from the pad's centre, in game pixels. */
  dx: number;
  dy: number;
}

export interface LilyPad {
  x: number;
  y: number;
  /** In game pixels. */
  radius: number;
  /** Direction of the pad's V-shaped slit, in radians. */
  slit: number;
  /** 0 or 1: which of two greens the pad uses, so neighbours differ. */
  tone: number;
  flower: Flower | null;
}

/** One floating speck of duckweed. */
export interface Speck {
  x: number;
  y: number;
  /** 0 or 1: which of two greens. */
  tone: number;
}

export interface Garden {
  pads: LilyPad[];
  duckweed: Speck[];
}

export interface GardenAmounts {
  pads: number;
  flowers: number;
  duckweed: number;
}

export const DEFAULT_AMOUNTS: GardenAmounts = { pads: 10, flowers: 3, duckweed: 140 };

/** Pads gather in this many clusters near the edges. */
const CLUSTERS = 3;
/** Every this many pads get clusters of their own, since more wouldn't fit in the first ones. */
const PADS_PER_GROUP = 10;
/** Smallest gap between two pads, in game pixels. */
export const PAD_GAP = 0.5;
const MIN_PAD_RADIUS = 5;
const MAX_PAD_RADIUS = 10;
/** Attempts per pad before giving up on fitting it in. */
const TRIES_PER_PAD = 40;
/** Attempts per duckweed speck, on average, before giving up. */
const TRIES_PER_SPECK = 10;

interface Cluster {
  x: number;
  y: number;
}

/** A spot near an edge or a corner of the pond, where pads gather. */
function clusterCentre(random: Random, bounds: Bounds): Cluster {
  const nearEdge = (size: number) => (random() < 0.5 ? random() * 0.2 * size : size - random() * 0.2 * size);
  let x = nearEdge(bounds.width);
  let y = nearEdge(bounds.height);
  // Half the clusters slide along an edge instead of sitting in a corner.
  if (random() < 0.5) {
    if (random() < 0.5) x = (0.15 + random() * 0.7) * bounds.width;
    else y = (0.15 + random() * 0.7) * bounds.height;
  }
  return { x, y };
}

/** A random offset of up to `spread` pixels, more often near zero. */
function scatter(random: Random, spread: number): { dx: number; dy: number } {
  const angle = random() * Math.PI * 2;
  const distance = random() * random() * spread;
  return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance };
}

function overlaps(pads: readonly LilyPad[], x: number, y: number, radius: number): boolean {
  for (const pad of pads) {
    if (Math.hypot(pad.x - x, pad.y - y) < pad.radius + radius + PAD_GAP) return true;
  }
  return false;
}

/**
 * Lays out lily pads, lotus flowers and duckweed for a pond of this size.
 * Pads cluster near the edges and never overlap; a pad that can't be fitted
 * is skipped, so very small ponds get fewer. The same random seed and size
 * always give the same garden, so it can be rebuilt when the window resizes.
 */
export function createGarden(random: Random, bounds: Bounds, amounts: GardenAmounts = DEFAULT_AMOUNTS): Garden {
  // Each plant gets its own random numbers, so changing the amount of one
  // doesn't move the others.
  const fork = (): Random => seededRandom(Math.floor(random() * 2 ** 32));
  const clusterRandom = fork();
  const padRandom = fork();
  const flowerRandom = fork();
  const duckweedRandom = fork();

  const groups = Math.max(1, Math.ceil(amounts.pads / PADS_PER_GROUP));
  const clusters: Cluster[] = [];
  for (let i = 0; i < CLUSTERS * groups; i++) clusters.push(clusterCentre(clusterRandom, bounds));

  const pads: LilyPad[] = [];
  for (let n = 0; n < amounts.pads; n++) {
    const group = Math.floor(n / PADS_PER_GROUP) * CLUSTERS;
    for (let attempt = 0; attempt < TRIES_PER_PAD; attempt++) {
      const cluster = clusters[group + Math.floor(padRandom() * CLUSTERS)];
      const radius = MIN_PAD_RADIUS + padRandom() * (MAX_PAD_RADIUS - MIN_PAD_RADIUS);
      const { dx, dy } = scatter(padRandom, 30);
      const x = cluster.x + dx;
      const y = cluster.y + dy;
      // The pad's centre stays on screen; its edge may hang off it.
      if (x < 0 || x > bounds.width || y < 0 || y > bounds.height) continue;
      if (overlaps(pads, x, y, radius)) continue;
      pads.push({ x, y, radius, slit: padRandom() * Math.PI * 2, tone: padRandom() < 0.5 ? 0 : 1, flower: null });
      break;
    }
  }

  // Flowers go on the first pads placed. New pads come after those, so adding
  // some never moves a flower. Even the smallest pad has room for one.
  for (let n = 0; n < Math.min(amounts.flowers, pads.length); n++) {
    const pad = pads[n];
    const { dx, dy } = scatter(flowerRandom, pad.radius * 0.3);
    pad.flower = { petals: 5 + Math.floor(flowerRandom() * 2), turn: flowerRandom() * Math.PI * 2, dx, dy };
  }

  // Specks that land off screen or on a pixel that already has one are thrown
  // away and tried again, up to a fixed budget, so the pond gets the full
  // amount without ever looping forever.
  const duckweed: Speck[] = [];
  const taken = new Set<number>();
  const budget = amounts.duckweed * TRIES_PER_SPECK;
  for (let attempt = 0; attempt < budget && duckweed.length < amounts.duckweed; attempt++) {
    const cluster = clusters[Math.floor(duckweedRandom() * CLUSTERS)];
    const { dx, dy } = scatter(duckweedRandom, 45);
    const x = Math.round(cluster.x + dx);
    const y = Math.round(cluster.y + dy);
    if (x < 0 || x >= bounds.width || y < 0 || y >= bounds.height) continue;
    const key = y * bounds.width + x;
    if (taken.has(key)) continue;
    taken.add(key);
    duckweed.push({ x, y, tone: duckweedRandom() < 0.6 ? 0 : 1 });
  }

  return { pads, duckweed };
}
