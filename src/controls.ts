/** What a toolbar button or keyboard shortcut asks the pond to do. */
export type Action = 'ambient' | 'hide' | 'scatter' | 'more' | 'fewer';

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
};

/** Only the count buttons repeat while a key is held; toggles would flicker. */
const REPEATS: ReadonlySet<Action> = new Set<Action>(['more', 'fewer']);

/**
 * The action a key press asks for, or null for none.
 *
 * Presses with Ctrl, Cmd or Alt are left to the browser (Ctrl+F is find).
 * Space is left alone while a button has focus, because the browser already
 * presses that button with it.
 */
export function actionForKey(press: KeyPress, focusOnButton: boolean): Action | null {
  if (press.ctrlKey || press.metaKey || press.altKey) return null;
  const key = press.key.toLowerCase();
  if (key === ' ' && focusOnButton) return null;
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
