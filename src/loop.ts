/** Longest step the pond takes in one frame, in seconds. */
export const MAX_STEP_SECONDS = 0.1;

/**
 * Seconds between two animation-frame timestamps (in milliseconds).
 *
 * Capped at `max` so that coming back to a background tab, or a slow frame,
 * doesn't make the fish jump across the pond. Returns 0 when time didn't move
 * forward or a timestamp is missing.
 */
export function frameSeconds(
  previousMs: number,
  nowMs: number,
  max: number = MAX_STEP_SECONDS,
): number {
  const seconds = (nowMs - previousMs) / 1000;
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.min(seconds, max);
}
