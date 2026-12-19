import './style.css';
import { hexToRgb } from './color';
import { createLook, FAMILY_COLOURS, pickFamily, type KoiLook } from './families';
import { createGarden, type Garden } from './garden';
import { createKoi, fitKoiInside, steerKoi, type Bounds, type Koi } from './koi';
import { frameSeconds } from './loop';
import { createMinnows, fitMinnowsInside, stepMinnows, type Minnow } from './minnows';
import {
  applyShadow,
  markKoiShadow,
  markPadShadow,
  paintDuckweed,
  paintKoi,
  paintMinnows,
  paintPad,
  type GardenColours,
  type MinnowColours,
} from './paint';
import { seededRandom } from './random';
import { fitBuffer } from './view';
import { buildShades, renderWater } from './water';

const canvasElement = document.querySelector<HTMLCanvasElement>('#pond');
if (!canvasElement) throw new Error('Missing <canvas id="pond"> in index.html');
const context = canvasElement.getContext('2d');
if (!context) throw new Error('This browser cannot draw on a 2D canvas');

const canvas: HTMLCanvasElement = canvasElement;
const ctx: CanvasRenderingContext2D = context;

const KOI_COUNT = 13;

const shades = buildShades({
  deep: hexToRgb('#123f31'),
  shallow: hexToRgb('#2e9a6e'),
  light: hexToRgb('#9ff0c6'),
});


const gardenColours: GardenColours = {
  pads: [hexToRgb('#3f8f3a'), hexToRgb('#4c9d40')],
  padRim: hexToRgb('#2c6a2b'),
  padLight: hexToRgb('#7cc263'),
  petal: hexToRgb('#f3a6c4'),
  petalTip: hexToRgb('#fde3ee'),
  flowerCentre: hexToRgb('#f5d64a'),
  duckweed: [hexToRgb('#8fd14f'), hexToRgb('#6cb83a')],
};

// Small fish swim deeper than the koi, so they show as dark shapes.
const minnowColours: MinnowColours = {
  head: hexToRgb('#173f33'),
  tail: hexToRgb('#24594a'),
};

/** A new garden on every visit, rebuilt from the same seed whenever the window resizes. */
const gardenSeed = Math.floor(Math.random() * 2 ** 32);

// Visitors who ask for less motion get a still pond.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Seconds the pond has been running, not counting time in a background tab. */
let elapsed = 0;
let lastFrameMs = performance.now();
let image = ctx.createImageData(1, 1);
let shadowMask = new Uint8Array(1);
const bounds: Bounds = { width: 1, height: 1 };
const school: Koi[] = [];
/** Each koi's family and pattern, at the same index as in `school`. */
const looks: KoiLook[] = [];
let garden: Garden = { pads: [], duckweed: [] };
let minnows: Minnow[] = [];

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const size = fitBuffer(window.innerWidth, window.innerHeight, dpr);

  canvas.width = size.width;
  canvas.height = size.height;
  canvas.style.width = `${(size.width * size.scale) / dpr}px`;
  canvas.style.height = `${(size.height * size.scale) / dpr}px`;

  // Changing the canvas size resets the context, so set this every time.
  ctx.imageSmoothingEnabled = false;
  // One pixel buffer and shadow mask per size, reused every frame.
  image = ctx.createImageData(size.width, size.height);
  shadowMask = new Uint8Array(size.width * size.height);
  // Move koi left outside a smaller pond back in now, since with reduced
  // motion they would never swim back on their own.
  bounds.width = size.width;
  bounds.height = size.height;
  for (const koi of school) fitKoiInside(koi, bounds);
  fitMinnowsInside(minnows, bounds);
  // Lay the plants out again for the new size, the same way as before.
  garden = createGarden(seededRandom(gardenSeed), bounds);
}

function update(seconds: number): void {
  for (const koi of school) steerKoi(koi, school, bounds, Math.random, seconds);
  stepMinnows(minnows, school, bounds, Math.random, seconds);
}

function draw(): void {
  const { data, width, height } = image;
  renderWater(data, width, height, elapsed, shades);
  // Minnows swim deepest: koi and pads, and their shadows, pass over them.
  paintMinnows(data, width, height, minnows, minnowColours);
  for (const koi of school) markKoiShadow(shadowMask, width, height, koi);
  applyShadow(data, shadowMask);
  for (let i = 0; i < school.length; i++) {
    const look = looks[i];
    paintKoi(data, width, height, school[i], FAMILY_COLOURS[look.family], look.spots);
  }
  // Pads float above the koi: their shadows fall on koi swimming underneath.
  for (const pad of garden.pads) markPadShadow(shadowMask, width, height, pad);
  applyShadow(data, shadowMask);
  for (const pad of garden.pads) paintPad(data, width, height, pad, gardenColours);
  paintDuckweed(data, width, height, garden.duckweed, gardenColours);
  ctx.putImageData(image, 0, 0);
}

function frame(nowMs: number): void {
  if (!reducedMotion.matches) {
    const seconds = frameSeconds(lastFrameMs, nowMs);
    elapsed += seconds;
    update(seconds);
  }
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
for (let i = 0; i < KOI_COUNT; i++) {
  school.push(createKoi(Math.random, bounds));
  looks.push(createLook(Math.random, pickFamily(Math.random)));
}
minnows = createMinnows(Math.random, bounds);
requestAnimationFrame(frame);
