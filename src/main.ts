import './style.css';
import { hexToRgb } from './color';
import { frameSeconds } from './loop';
import { fitBuffer } from './view';
import { buildShades, renderWater } from './water';

const canvasElement = document.querySelector<HTMLCanvasElement>('#pond');
if (!canvasElement) throw new Error('Missing <canvas id="pond"> in index.html');
const context = canvasElement.getContext('2d');
if (!context) throw new Error('This browser cannot draw on a 2D canvas');

const canvas: HTMLCanvasElement = canvasElement;
const ctx: CanvasRenderingContext2D = context;

const shades = buildShades({
  deep: hexToRgb('#123f31'),
  shallow: hexToRgb('#2e9a6e'),
  light: hexToRgb('#9ff0c6'),
});

// Visitors who ask for less motion get a still pond.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Seconds the pond has been running, not counting time in a background tab. */
let elapsed = 0;
let lastFrameMs = performance.now();
let image = ctx.createImageData(1, 1);

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const size = fitBuffer(window.innerWidth, window.innerHeight, dpr);

  canvas.width = size.width;
  canvas.height = size.height;
  canvas.style.width = `${(size.width * size.scale) / dpr}px`;
  canvas.style.height = `${(size.height * size.scale) / dpr}px`;

  // Changing the canvas size resets the context, so set this every time.
  ctx.imageSmoothingEnabled = false;
  // One pixel buffer per size, reused every frame.
  image = ctx.createImageData(size.width, size.height);
}

function draw(): void {
  renderWater(image.data, image.width, image.height, elapsed, shades);
  ctx.putImageData(image, 0, 0);
}

function frame(nowMs: number): void {
  if (!reducedMotion.matches) elapsed += frameSeconds(lastFrameMs, nowMs);
  lastFrameMs = nowMs;
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  // Browsers stop animation frames in background tabs; start timing afresh on return.
  if (!document.hidden) lastFrameMs = performance.now();
});

resize();
requestAnimationFrame(frame);
