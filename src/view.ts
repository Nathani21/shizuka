/** Height of the pond in game pixels. The width follows the screen's shape. */
export const TARGET_HEIGHT = 180;

export interface BufferSize {
  /** Width of the drawing buffer, in game pixels. */
  width: number;
  /** Height of the drawing buffer, in game pixels. */
  height: number;
  /** Device pixels per game pixel. Always a whole number, so every game pixel is the same size. */
  scale: number;
}

/** Treats sizes a browser can report while minimised or loading (0, NaN) as 1. */
function positive(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * Picks a small drawing buffer and a whole-number scale for a screen.
 *
 * The buffer is at least as big as the screen once scaled up, and less than
 * one game pixel bigger on each side, so the overflow can be cropped evenly.
 */
export function fitBuffer(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  targetHeight: number = TARGET_HEIGHT,
): BufferSize {
  const dpr = positive(devicePixelRatio);
  const deviceWidth = positive(cssWidth) * dpr;
  const deviceHeight = positive(cssHeight) * dpr;
  const scale = Math.max(1, Math.round(deviceHeight / positive(targetHeight)));

  return {
    width: Math.ceil(deviceWidth / scale),
    height: Math.ceil(deviceHeight / scale),
    scale,
  };
}
