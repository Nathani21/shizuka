import type { Random } from './random';

/** The pond's sounds. Each is a loop made in code, so there are no audio files. */
export type SoundName = 'water' | 'rain';

/** Length of each loop, in seconds; long enough that the repeat isn't noticed. */
export const LOOP_SECONDS = 10;
/** Loudest a loop's samples get, leaving room for both to play together. */
export const PEAK = 0.8;

/** How loud each sound should be right now, from 0 (silent) to 1. */
export function soundLevels(on: boolean, raining: boolean): Record<SoundName, number> {
  if (!on) return { water: 0, rain: 0 };
  // The water steps back in the rain, as it would be drowned out by it.
  return raining ? { water: 0.25, rain: 0.45 } : { water: 0.5, rain: 0 };
}

/** How far a one-pole filter moves each sample to cut off around `frequency`. */
function smoothing(frequency: number, sampleRate: number): number {
  return 1 - Math.exp((-2 * Math.PI * frequency) / sampleRate);
}

/**
 * Noise between two frequencies that repeats without a click: extra samples
 * past the end are blended into the start.
 */
function noiseLoop(length: number, sampleRate: number, low: number, high: number, random: Random): Float32Array<ArrayBuffer> {
  const overlap = Math.min(length, Math.round(sampleRate * 0.5));
  const out = new Float32Array(length);
  const soften = smoothing(high, sampleRate);
  const rumble = smoothing(low, sampleRate);
  let a = 0;
  let b = 0;
  let slow = 0;
  for (let i = 0; i < length + overlap; i++) {
    a += ((random() * 2 - 1) - a) * soften;
    b += (a - b) * soften;
    slow += (b - slow) * rumble;
    const sample = b - slow;
    if (i < length) {
      // Fades in over the overlap while the tail below fades out.
      out[i] = i < overlap ? sample * Math.sin(((i / overlap) * Math.PI) / 2) : sample;
    } else {
      out[i - length] += sample * Math.cos((((i - length) / overlap) * Math.PI) / 2);
    }
  }
  return out;
}

/** Scales samples so the loudest reaches `peak`. */
function scaleTo(samples: Float32Array, peak: number): void {
  let loudest = 0;
  for (const sample of samples) loudest = Math.max(loudest, Math.abs(sample));
  if (loudest === 0) return;
  for (let i = 0; i < samples.length; i++) samples[i] *= peak / loudest;
}

/**
 * Adds a short falling-away tone, such as a drip. One that runs past the end
 * carries on at the start, so the loop stays seamless.
 */
function addDrip(
  samples: Float32Array,
  sampleRate: number,
  start: number,
  drip: { frequency: number; rise: number; seconds: number; loudness: number },
): void {
  const length = Math.min(samples.length, Math.round(drip.seconds * 6 * sampleRate));
  const attack = sampleRate * 0.002;
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    phase += (2 * Math.PI * drip.frequency * (1 + drip.rise * t)) / sampleRate;
    const fade = Math.exp(-t / drip.seconds) * Math.min(1, i / attack);
    samples[(start + i) % samples.length] += Math.sin(phase) * fade * drip.loudness;
  }
}

/** Still water: a low, slowly swelling murmur with a soft drip now and then. */
export function waterLoop(sampleRate: number, random: Random): Float32Array<ArrayBuffer> {
  const length = Math.round(sampleRate * LOOP_SECONDS);
  const samples = noiseLoop(length, sampleRate, 120, 500, random);
  scaleTo(samples, 0.45);
  for (let i = 0; i < length; i++) {
    // Whole numbers of swells per loop, so the start and end match.
    const turn = (i / length) * 2 * Math.PI;
    samples[i] *= 0.7 + 0.2 * Math.sin(turn * 2) + 0.1 * Math.sin(turn * 5);
  }
  for (let n = 0; n < LOOP_SECONDS; n++) {
    addDrip(samples, sampleRate, Math.floor(random() * length), {
      frequency: 450 + random() * 500,
      rise: 4,
      seconds: 0.04 + random() * 0.03,
      loudness: 0.12 + random() * 0.2,
    });
  }
  scaleTo(samples, PEAK);
  return samples;
}

/** Rain on water: a steady hush under many tiny drops. */
export function rainLoop(sampleRate: number, random: Random): Float32Array<ArrayBuffer> {
  const length = Math.round(sampleRate * LOOP_SECONDS);
  const samples = noiseLoop(length, sampleRate, 500, 5000, random);
  scaleTo(samples, 0.5);
  for (let n = 0; n < LOOP_SECONDS * 60; n++) {
    addDrip(samples, sampleRate, Math.floor(random() * length), {
      frequency: 1200 + random() * 2500,
      rise: 8,
      seconds: 0.004 + random() * 0.008,
      loudness: 0.05 + random() * random() * 0.35,
    });
  }
  scaleTo(samples, PEAK);
  return samples;
}
