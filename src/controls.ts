/** What a toolbar button or keyboard shortcut asks the pond to do. */
export type Action = 'ambient' | 'hide' | 'scatter' | 'more' | 'fewer' | 'weather' | 'rain' | 'feed' | 'sound' | 'settings';

export const MIN_KOI = 1;
export const MAX_KOI = 30;
export const DEFAULT_KOI = 13;

/** The parts of a keyboard event that decide the action. */
export interface KeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  /** True while a key is held down and the browser repeats it. */
  repeat: boolean;
}

/** Keys for each action. A Record, so a new action without a key fails the build. */
const KEYS: Record<Action, readonly string[]> = {
  ambient: ['f'],
  hide: ['h'],
  scatter: [' '],
  more: ['+', '='],
  fewer: ['-', '_'],
  weather: ['w'],
  rain: ['r'],
  feed: ['e'],
  sound: ['m'],
  settings: ['s'],
};

/**
 * What has keyboard focus when a key is pressed. A colour picker counts as a
 * button, since Space opens it. The weather menu is apart from other menus
 * because W is its own shortcut.
 */
export type Focus = 'page' | 'button' | 'menu' | 'weather-menu';

/** Only the count buttons repeat while a key is held; toggles would flicker. */
const REPEATS: ReadonlySet<Action> = new Set<Action>(['more', 'fewer']);

/**
 * The action a key press asks for, or null for none.
 *
 * Presses with Ctrl, Cmd or Alt are left to the browser (Ctrl+F is find).
 * Space is left alone while a button or a menu has focus, because
 * the browser already uses it there (pressing the button, opening the menu).
 * Letters are left to a focused menu too, so typing an option's name (the
 * "h" in "Moonlight") picks it instead of hiding the toolbar. W still cycles
 * the weather from the weather menu, but not from others ("Showa" has a w).
 */
export function actionForKey(press: KeyPress, focus: Focus): Action | null {
  if (press.ctrlKey || press.metaKey || press.altKey) return null;
  const key = press.key.toLowerCase();
  if (key === ' ' && focus !== 'page') return null;
  const onMenu = focus === 'menu' || focus === 'weather-menu';
  if (onMenu && /^[a-z]$/.test(key) && !(focus === 'weather-menu' && key === 'w')) return null;
  for (const action of Object.keys(KEYS) as Action[]) {
    if (!KEYS[action].includes(key)) continue;
    if (press.repeat && !REPEATS.has(action)) return null;
    return action;
  }
  return null;
}

/** Keeps a koi count a whole number from MIN_KOI to MAX_KOI. */
export function clampKoiCount(count: number): number {
  if (!Number.isFinite(count)) return DEFAULT_KOI;
  return Math.min(MAX_KOI, Math.max(MIN_KOI, Math.round(count)));
}

/** Whether Ambient mode is on and whether the toolbar is hidden. */
export interface UiState {
  ambient: boolean;
  hidden: boolean;
}

export const UI_SHOWN: UiState = { ambient: false, hidden: false };

/**
 * Ambient on: hide the bar (fullscreen is asked for separately and may not
 * happen). Ambient off: bring everything back. Kept apart from fullscreen so
 * browsers without it still toggle cleanly.
 */
export function toggleAmbient(state: UiState): UiState {
  return state.ambient ? UI_SHOWN : { ambient: true, hidden: true };
}

/** Hide UI: hides the bar; showing it again also ends Ambient mode. */
export function toggleHidden(state: UiState): UiState {
  return state.hidden ? UI_SHOWN : { ambient: state.ambient, hidden: true };
}

/** A tap on the pond, or leaving fullscreen: everything back to normal. */
export function showUi(): UiState {
  return UI_SHOWN;
}
