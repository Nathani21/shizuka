import { describe, expect, it } from 'vitest';
import {
  actionForKey,
  clampKoiCount,
  DEFAULT_KOI,
  MAX_KOI,
  MIN_KOI,
  showUi,
  toggleAmbient,
  toggleHidden,
  UI_SHOWN,
  type KeyPress,
} from '../src/controls';

function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  return { key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...extra };
}

describe('actionForKey', () => {
  it('maps each shortcut to its action', () => {
    expect(actionForKey(press('f'), false)).toBe('ambient');
    expect(actionForKey(press('h'), false)).toBe('hide');
    expect(actionForKey(press(' '), false)).toBe('scatter');
    expect(actionForKey(press('+'), false)).toBe('more');
    expect(actionForKey(press('='), false)).toBe('more'); // + without Shift
    expect(actionForKey(press('-'), false)).toBe('fewer');
    expect(actionForKey(press('w'), false)).toBe('weather');
  });

  it('ignores letter case, so Caps Lock and Shift still work', () => {
    expect(actionForKey(press('F'), false)).toBe('ambient');
    expect(actionForKey(press('H'), false)).toBe('hide');
  });

  it('leaves browser shortcuts alone', () => {
    expect(actionForKey(press('f', { ctrlKey: true }), false)).toBeNull(); // find
    expect(actionForKey(press('f', { metaKey: true }), false)).toBeNull();
    expect(actionForKey(press('h', { altKey: true }), false)).toBeNull();
  });

  it("lets Space press a focused button or open the weather menu instead of scattering", () => {
    expect(actionForKey(press(' '), true)).toBeNull();
    expect(actionForKey(press('f'), true)).toBe('ambient');
  });

  it('repeats only the count keys while a key is held', () => {
    expect(actionForKey(press('+', { repeat: true }), false)).toBe('more');
    expect(actionForKey(press('-', { repeat: true }), false)).toBe('fewer');
    expect(actionForKey(press('f', { repeat: true }), false)).toBeNull();
    expect(actionForKey(press('h', { repeat: true }), false)).toBeNull();
    expect(actionForKey(press('w', { repeat: true }), false)).toBeNull();
    expect(actionForKey(press(' ', { repeat: true }), false)).toBeNull();
  });

  it('ignores every other key', () => {
    for (const key of ['a', 'Enter', 'Escape', 'Tab', 'ArrowUp', 'F11']) {
      expect(actionForKey(press(key), false)).toBeNull();
    }
  });
});

describe('clampKoiCount', () => {
  it('keeps counts within the limits', () => {
    expect(clampKoiCount(0)).toBe(MIN_KOI);
    expect(clampKoiCount(-5)).toBe(MIN_KOI);
    expect(clampKoiCount(MAX_KOI + 1)).toBe(MAX_KOI);
    expect(clampKoiCount(13)).toBe(13);
  });

  it('rounds to whole koi and falls back to the default for nonsense', () => {
    expect(clampKoiCount(4.6)).toBe(5);
    expect(clampKoiCount(Number.NaN)).toBe(DEFAULT_KOI);
    expect(clampKoiCount(Number.POSITIVE_INFINITY)).toBe(DEFAULT_KOI);
  });

  it('starts with a default inside the limits', () => {
    expect(DEFAULT_KOI).toBeGreaterThanOrEqual(MIN_KOI);
    expect(DEFAULT_KOI).toBeLessThanOrEqual(MAX_KOI);
  });
});

describe('toolbar state', () => {
  it('turns Ambient on with the bar hidden, and off with everything back', () => {
    const on = toggleAmbient(UI_SHOWN);
    expect(on).toEqual({ ambient: true, hidden: true });
    expect(toggleAmbient(on)).toEqual(UI_SHOWN);
  });

  it('toggles Ambient cleanly without fullscreen, however often it is pressed', () => {
    // The bug: without fullscreen, a second press hid the bar again.
    let state = UI_SHOWN;
    for (let i = 0; i < 4; i++) {
      state = toggleAmbient(state);
      expect(state.ambient).toBe(i % 2 === 0);
      expect(state.hidden).toBe(i % 2 === 0);
    }
  });

  it('hides and shows the bar with Hide UI', () => {
    const hidden = toggleHidden(UI_SHOWN);
    expect(hidden).toEqual({ ambient: false, hidden: true });
    expect(toggleHidden(hidden)).toEqual(UI_SHOWN);
  });

  it('ends Ambient when Hide UI or a tap brings the bar back', () => {
    const ambient = toggleAmbient(UI_SHOWN);
    expect(toggleHidden(ambient)).toEqual(UI_SHOWN);
    expect(showUi()).toEqual(UI_SHOWN);
  });
});
