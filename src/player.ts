import type { Random } from './random';
import { rainLoop, waterLoop, type SoundName } from './sound';

/** Plays the pond's sounds through the browser. The only file that touches Web Audio. */
export interface Player {
  /** Fades each sound to its level, and rests the audio when all are silent. */
  setLevels(levels: Record<SoundName, number>): void;
  /** Starts again after the browser paused the audio by itself (a phone call, a locked screen). */
  wake(): void;
}

/** Roughly how long a fade takes, in seconds. */
const FADE_SECONDS = 0.3;
/** After this long the fade can't be heard any more, in milliseconds. */
const SILENT_AFTER_MS = FADE_SECONDS * 6 * 1000;

/** Whether this browser can play the pond's sounds at all. */
export function canPlay(): boolean {
  return typeof AudioContext !== 'undefined';
}

/**
 * Makes the player. Browsers only allow sound after a click, tap or key press,
 * so call this from one. Making the loops takes a moment, so it isn't done
 * until someone turns the sound on.
 */
export function createPlayer(random: Random): Player {
  const audio = new AudioContext();

  function start(samples: Float32Array<ArrayBuffer>): GainNode {
    const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = audio.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(audio.destination);
    source.start();
    return gain;
  }

  const gains: Record<SoundName, GainNode> = {
    water: start(waterLoop(audio.sampleRate, random)),
    rain: start(rainLoop(audio.sampleRate, random)),
  };
  let audible = false;
  let rest: number | undefined;

  function wake(): void {
    if (audible && audio.state !== 'running') audio.resume().catch(() => {});
  }

  return {
    setLevels(levels) {
      audible = levels.water > 0 || levels.rain > 0;
      window.clearTimeout(rest);
      wake();
      gains.water.gain.setTargetAtTime(levels.water, audio.currentTime, FADE_SECONDS);
      gains.rain.gain.setTargetAtTime(levels.rain, audio.currentTime, FADE_SECONDS);
      if (!audible) rest = window.setTimeout(() => void audio.suspend().catch(() => {}), SILENT_AFTER_MS);
    },
    wake,
  };
}
