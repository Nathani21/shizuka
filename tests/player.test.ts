import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayer } from '../src/player';
import { seededRandom } from '../src/random';

const ON = { water: 0.5, rain: 0 };
const OFF = { water: 0, rain: 0 };

/** A stand-in for the browser's audio, whose suspend() finishes only when told to. */
class FakeAudio {
  static made: FakeAudio[] = [];
  static failOnBuffer = 0;
  state = 'running';
  sampleRate = 1000;
  currentTime = 0;
  destination = {};
  buffers = 0;
  suspends = 0;
  finishSuspend = (): void => {};

  constructor() {
    FakeAudio.made.push(this);
  }

  createBuffer(): unknown {
    if (++this.buffers === FakeAudio.failOnBuffer) throw new Error('no memory');
    return { copyToChannel: () => {} };
  }

  createBufferSource(): unknown {
    return { connect: (next: unknown) => next, start: () => {} };
  }

  createGain(): unknown {
    return { gain: { value: 0, setTargetAtTime: () => {} }, connect: (next: unknown) => next };
  }

  suspend(): Promise<void> {
    this.suspends++;
    return new Promise((resolve) => {
      this.finishSuspend = () => {
        this.state = 'suspended';
        resolve();
      };
    });
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
}

beforeEach(() => {
  FakeAudio.made = [];
  FakeAudio.failOnBuffer = 0;
  vi.stubGlobal('AudioContext', FakeAudio);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createPlayer', () => {
  it('closes the audio if setting up a sound fails', () => {
    FakeAudio.failOnBuffer = 2; // the water is already playing when the rain fails
    expect(() => createPlayer(seededRandom(1))).toThrow('no memory');
    expect(FakeAudio.made[0].state).toBe('closed');
  });

  it('rests the audio once it has faded out, and wakes it when turned on again', async () => {
    const player = createPlayer(seededRandom(1));
    const audio = FakeAudio.made[0];
    player.setLevels(ON);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(audio.suspends).toBe(0);
    player.setLevels(OFF);
    await vi.advanceTimersByTimeAsync(2_000);
    audio.finishSuspend();
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.state).toBe('suspended');
    player.setLevels(ON);
    expect(audio.state).toBe('running');
  });

  it('does not rest if turned back on during the fade', async () => {
    const player = createPlayer(seededRandom(1));
    player.setLevels(OFF);
    await vi.advanceTimersByTimeAsync(1_000);
    player.setLevels(ON);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(FakeAudio.made[0].suspends).toBe(0);
  });

  it('keeps playing if turned on while the audio is still going to rest', async () => {
    const player = createPlayer(seededRandom(1));
    const audio = FakeAudio.made[0];
    player.setLevels(OFF);
    await vi.advanceTimersByTimeAsync(2_000);
    player.setLevels(ON); // suspend() was called but hasn't finished, so the state is still "running"
    audio.finishSuspend();
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.state).toBe('running');
  });

  it('rests on time even if silent levels keep coming', async () => {
    const player = createPlayer(seededRandom(1));
    player.setLevels(OFF);
    await vi.advanceTimersByTimeAsync(1_500);
    player.setLevels(OFF); // rain switched while the sound is off
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeAudio.made[0].suspends).toBe(1);
  });
});
