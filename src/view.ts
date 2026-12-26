/**
 * Length of the pond's shorter side in game pixels: its height on a laptop,
 * its width on a phone held upright. The longer side follows the screen's shape.
 */
export const TARGET_SHORT_SIDE = 180;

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
 * The scale is chosen so the shorter side comes out near TARGET_SHORT_SIDE,
 * which keeps game pixels the same size whichever way a phone is held.
 * The buffer is at least as big as the screen once scaled up, and less than
 * one game pixel bigger on each side, so the overflow can be cropped evenly.
 */
export function fitBuffer(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  targetShortSide: number = TARGET_SHORT_SIDE,
): BufferSize {
  const dpr = positive(devicePixelRatio);
  const deviceWidth = positive(cssWidth) * dpr;
  const deviceHeight = positive(cssHeight) * dpr;
  const shortSide = Math.min(deviceWidth, deviceHeight);
  const scale = Math.max(1, Math.round(shortSide / positive(targetShortSide)));

  return {
    width: Math.ceil(deviceWidth / scale),
    height: Math.ceil(deviceHeight / scale),
    scale,
  };
}

/** Turns a position on the screen into game pixels, given where the canvas sits on the page. */
export function screenToPond(
  screenX: number,
  screenY: number,
  canvas: { left: number; top: number; width: number; height: number },
  buffer: { width: number; height: number },
): { x: number; y: number } {
  return {
    x: ((screenX - canvas.left) / positive(canvas.width)) * buffer.width,
    y: ((screenY - canvas.top) / positive(canvas.height)) * buffer.height,
  };
}
