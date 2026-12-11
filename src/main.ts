import './style.css';
import { frameSeconds } from './loop';
import { fitBuffer } from './view';

const canvasElement = document.querySelector<HTMLCanvasElement>('#pond');
if (!canvasElement) throw new Error('Missing <canvas id="pond"> in index.html');
const context = canvasElement.getContext('2d');
if (!context) throw new Error('This browser cannot draw on a 2D canvas');

const canvas: HTMLCanvasElement = canvasElement;
const ctx: CanvasRenderingContext2D = context;

/** Seconds the pond has been running, not counting time in a background tab. */
let elapsed = 0;
let lastFrameMs = performance.now();

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const size = fitBuffer(window.innerWidth, window.innerHeight, dpr);

  canvas.width = size.width;
  canvas.height = size.height;
  canvas.style.width = `${(size.width * size.scale) / dpr}px`;
  canvas.style.height = `${(size.height * size.scale) / dpr}px`;

  // Changing the canvas size resets the context, so set this every time.
  ctx.imageSmoothingEnabled = false;
}

function draw(): void {
  const { width, height } = canvas;

  ctx.fillStyle = '#1f5f4a';
  ctx.fillRect(0, 0, width, height);

  // Placeholder until the water PR: one ripple that grows and fades,
  // to show the loop is running and the pixels are crisp.
  const progress = (elapsed % 3) / 3;
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#bfe8d4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(Math.floor(width / 2) + 0.5, Math.floor(height / 2) + 0.5, 4 + progress * 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function frame(nowMs: number): void {
  elapsed += frameSeconds(lastFrameMs, nowMs);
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
