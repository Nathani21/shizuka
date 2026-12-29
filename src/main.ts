import './style.css';
import {
  chooseKoiColour,
  chooseWaterColour,
  KOI_PARTS,
  koiColours,
  noChoices,
  WATER_PARTS,
  weatherLook,
  type ColourChoices,
  type KoiPart,
  type WaterPart,
} from './choices';
import { hexToRgb, parseHex, rgbToHex } from './color';
import {
  actionForKey,
  clampKoiCount,
  MAX_KOI,
  MIN_KOI,
  showUi,
  toggleAmbient,
  toggleHidden,
  UI_SHOWN,
  type Action,
  type Focus,
  type UiState,
} from './controls';
import {
  createLook,
  FAMILY_NAMES,
  hasMarkings,
  KOI_FAMILIES,
  pickFamily,
  type KoiColours,
  type KoiFamily,
  type KoiLook,
} from './families';
import { dropFood, fitFoodInside, nearestPellet, stepFood, type Pellet } from './food';
import { createGarden, type Garden, type GardenAmounts } from './garden';
import { createKoi, fitKoiInside, scatterKoi, steerKoi, type Bounds, type Koi, type Point } from './koi';
import { frameSeconds } from './loop';
import { createMinnows, fitMinnowsInside, scatterMinnows, stepMinnows, type Minnow } from './minnows';
import {
  applyShadow,
  markKoiShadow,
  markPadShadow,
  paintDuckweed,
  paintFood,
  paintKoi,
  paintMinnows,
  paintPad,
  paintRipples,
  type FoodColours,
  type GardenColours,
  type MinnowColours,
} from './paint';
import { canPlay, createPlayer, type Player } from './player';
import { clearRain, createRain, fitRain, settleRain, stepRain } from './rain';
import { seededRandom } from './random';
import { canSave, clampPlant, defaultSettings, loadSettings, PLANT_RANGES, saveSettings, type Settings } from './settings';
import { soundLevels } from './sound';
import { fitBuffer, screenToPond } from './view';
import { isSkipped, TOGGLE, visitUrl } from './visits';
import { buildShades, renderWater } from './water';
import {
  applyGrade,
  blendLooks,
  buildGrade,
  isIdentityGrade,
  nextWeather,
  parseWeather,
  transitionProgress,
  WEATHER_NAMES,
  WEATHERS,
  type Weather,
  type WeatherLook,
} from './weather';

const canvasElement = document.querySelector<HTMLCanvasElement>('#pond');
if (!canvasElement) throw new Error('Missing <canvas id="pond"> in index.html');
const context = canvasElement.getContext('2d');
if (!context) throw new Error('This browser cannot draw on a 2D canvas');

const canvas: HTMLCanvasElement = canvasElement;
const ctx: CanvasRenderingContext2D = context;

/** Finds an element the page must have, with a clear error if index.html lost it. */
function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
}

const ambientButton = byId<HTMLButtonElement>('ambient-button');
const hideButton = byId<HTMLButtonElement>('hide-button');
const scatterButton = byId<HTMLButtonElement>('scatter-button');
const fewerButton = byId<HTMLButtonElement>('fewer-koi');
const moreButton = byId<HTMLButtonElement>('more-koi');
const countOutput = byId<HTMLOutputElement>('koi-count');
const toolbar = byId<HTMLElement>('toolbar');
const weatherSelect = byId<HTMLSelectElement>('weather');
const feedButton = byId<HTMLButtonElement>('feed-button');
const rainButton = byId<HTMLButtonElement>('rain-button');
const soundButton = byId<HTMLButtonElement>('sound-button');
const settingsButton = byId<HTMLButtonElement>('settings-button');
const settingsPanel = byId<HTMLElement>('settings-panel');
const settingsNote = byId<HTMLElement>('settings-note');
const resetButton = byId<HTMLButtonElement>('reset-button');
/** Each plant's slider and the number beside it. */
const plantControls: Record<keyof GardenAmounts, { slider: HTMLInputElement; value: HTMLOutputElement }> = {
  pads: { slider: byId<HTMLInputElement>('pads'), value: byId<HTMLOutputElement>('pads-value') },
  flowers: { slider: byId<HTMLInputElement>('flowers'), value: byId<HTMLOutputElement>('flowers-value') },
  duckweed: { slider: byId<HTMLInputElement>('duckweed'), value: byId<HTMLOutputElement>('duckweed-value') },
};
const PLANTS = Object.keys(plantControls) as (keyof GardenAmounts)[];

const familySelect = byId<HTMLSelectElement>('koi-family');
const koiPickers: Record<KoiPart, HTMLInputElement> = {
  body: byId<HTMLInputElement>('koi-body'),
  accent: byId<HTMLInputElement>('koi-accent'),
  marking: byId<HTMLInputElement>('koi-marking'),
  fins: byId<HTMLInputElement>('koi-fins'),
};
const waterPickers: Record<WaterPart, HTMLInputElement> = {
  deep: byId<HTMLInputElement>('water-deep'),
  shallow: byId<HTMLInputElement>('water-shallow'),
};
const waterWeather = byId<HTMLElement>('water-weather');
const resetColoursButton = byId<HTMLButtonElement>('reset-colours-button');

const storage = (): Storage => window.localStorage;
const saved = loadSettings(storage);

/** How long one weather takes to fade into the next. */
const WEATHER_FADE_MS = 1500;

let weather: Weather = saved.weather;
let choices: ColourChoices = saved.colours;
let look: WeatherLook = weatherLook(choices, weather);
let shades = buildShades(look.water);
let gradeTable = buildGrade(look.grade);
let gradeChangesNothing = isIdentityGrade(look.grade);
/** The fade in progress, or null when the weather is settled. */
let fade: { from: WeatherLook; to: WeatherLook; startMs: number } | null = null;

/** Every family's colours with the visitor's picks applied, worked out only when they change. */
function allKoiColours(): Record<KoiFamily, KoiColours> {
  return {
    kohaku: koiColours(choices, 'kohaku'),
    sanke: koiColours(choices, 'sanke'),
    showa: koiColours(choices, 'showa'),
    ogon: koiColours(choices, 'ogon'),
    asagi: koiColours(choices, 'asagi'),
  };
}

let familyColours = allKoiColours();
/** The family whose colours the settings panel shows. */
let shownFamily: KoiFamily = 'kohaku';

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

const rippleColour = hexToRgb('#e4f7ee');
const foodColours: FoodColours = { top: hexToRgb('#f0b25e'), bottom: hexToRgb('#9a5a26') };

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
let plants: GardenAmounts = saved.plants;
let garden: Garden = { pads: [], duckweed: [] };
let minnows: Minnow[] = [];
/** The motion setting the pond was last suited to. */
let motionApplied = reducedMotion.matches;
const food: Pellet[] = [];
let raining = saved.rain;
const rain = createRain(bounds);
/** Off on every visit: a page shouldn't start making noise by itself. */
let soundOn = false;
/** Made the first time the sound is turned on. */
let player: Player | null = null;

/** Lays the plants out for the pond's size, the same way each time it's called in one visit. */
function plantGarden(): void {
  garden = createGarden(seededRandom(gardenSeed), bounds, plants);
}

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
  plantGarden();
  fitFoodInside(food, bounds);
  fitRain(rain, bounds);
  // A still pond never steps its rain, so spread the ripples over the new size here.
  if (raining && reducedMotion.matches) settleRain(rain, bounds, Math.random);
}

function update(seconds: number): void {
  for (const koi of school) {
    steerKoi(koi, school, bounds, Math.random, seconds, nearestPellet(food, koi.body[0]));
  }
  stepFood(food, school, seconds);
  stepMinnows(minnows, school, bounds, Math.random, seconds);
  stepRain(rain, bounds, Math.random, seconds, raining);
}

/** Moves a weather fade along. Only rebuilds colours while a fade is running. */
function updateWeather(nowMs: number): void {
  if (!fade) return;
  const progress = transitionProgress(fade.startMs, nowMs, reducedMotion.matches ? 0 : WEATHER_FADE_MS);
  look = blendLooks(fade.from, fade.to, progress);
  shades = buildShades(look.water);
  gradeTable = buildGrade(look.grade);
  gradeChangesNothing = isIdentityGrade(look.grade);
  if (progress >= 1) fade = null;
}

function setWeather(next: Weather): void {
  weather = next;
  weatherSelect.value = next;
  // Start from the look on screen now, so changing again mid-fade doesn't jump.
  fade = { from: look, to: weatherLook(choices, next), startMs: performance.now() };
  showColours();
}

/** Drops food for the koi. With reduced motion they stay still and couldn't eat it, so nothing falls. */
function feed(at: Point): void {
  if (!reducedMotion.matches) dropFood(food, at, bounds, Math.random);
}

/** Rain on or off. With reduced motion it shows as a still picture of ripples. */
function setRain(on: boolean): void {
  raining = on;
  rainButton.setAttribute('aria-pressed', String(on));
  player?.setLevels(soundLevels(soundOn, raining));
  if (!reducedMotion.matches) return;
  if (on) settleRain(rain, bounds, Math.random);
  else clearRain(rain);
}

function setSound(on: boolean): void {
  if (on && !player) {
    try {
      player = createPlayer(Math.random);
    } catch {
      // No audio device, or the browser refused: leave the sound off.
      return;
    }
  }
  soundOn = on;
  soundButton.setAttribute('aria-pressed', String(on));
  player?.setLevels(soundLevels(soundOn, raining));
}

function draw(): void {
  const { data, width, height } = image;
  renderWater(data, width, height, elapsed, shades, look.light);
  // Minnows swim deepest: koi and pads, and their shadows, pass over them.
  paintMinnows(data, width, height, minnows, minnowColours);
  for (const koi of school) markKoiShadow(shadowMask, width, height, koi);
  applyShadow(data, shadowMask);
  for (let i = 0; i < school.length; i++) {
    const look = looks[i];
    paintKoi(data, width, height, school[i], familyColours[look.family], look.spots);
  }
  // Rain lands on the surface: over the koi, but under the pads.
  paintRipples(data, width, height, rain, rippleColour);
  // Pads float above the koi: their shadows fall on koi swimming underneath.
  for (const pad of garden.pads) markPadShadow(shadowMask, width, height, pad);
  applyShadow(data, shadowMask);
  for (const pad of garden.pads) paintPad(data, width, height, pad, gardenColours);
  paintDuckweed(data, width, height, garden.duckweed, gardenColours);
  // Food floats on top, so it can be seen wherever it lands.
  paintFood(data, width, height, food, foodColours);
  // The weather's colour wash goes over everything, koi and plants included.
  if (!gradeChangesNothing) applyGrade(data, gradeTable);
  ctx.putImageData(image, 0, 0);
}

function frame(nowMs: number): void {
  // Checked here because the setting's 'change' event doesn't reliably arrive
  // in Chromium when the setting is also read every frame.
  if (reducedMotion.matches !== motionApplied) applyMotionSetting();
  if (!reducedMotion.matches) {
    const seconds = frameSeconds(lastFrameMs, nowMs);
    elapsed += seconds;
    update(seconds);
  }
  lastFrameMs = nowMs;
  updateWeather(nowMs);
  draw();
  requestAnimationFrame(frame);
}

function addKoi(): void {
  school.push(createKoi(Math.random, bounds));
  looks.push(createLook(Math.random, pickFamily(Math.random)));
}

/** Adds or removes koi to reach `target` (kept within MIN_KOI to MAX_KOI). */
function setKoiCount(target: number): void {
  const count = clampKoiCount(target);
  while (school.length < count) addKoi();
  school.length = count;
  looks.length = count;
  countOutput.textContent = String(count);
  showFamilyCounts();
  fewerButton.disabled = count <= MIN_KOI;
  moreButton.disabled = count >= MAX_KOI;
}

let ui: UiState = UI_SHOWN;

/**
 * Shows the new toolbar state on the page, and asks for fullscreen (or leaves
 * it) to match Ambient mode. Where fullscreen isn't possible (iPhone Safari,
 * or the request is refused), Ambient still counts as on with the bar hidden.
 */
function applyUi(next: UiState): void {
  ui = next;
  document.body.classList.toggle('ui-hidden', next.hidden);
  // The CSS fade takes 0.3 s; inert takes the buttons out of reach (Tab,
  // clicks, screen readers) at once instead of when the fade ends.
  toolbar.inert = next.hidden;
  ambientButton.setAttribute('aria-pressed', String(next.ambient));
  if (next.hidden) setSettingsOpen(false);

  if (next.ambient && !document.fullscreenElement && document.fullscreenEnabled) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else if (!next.ambient && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}

/** Tells the visitor in the panel whether their changes are kept. */
function showSaveNote(works: boolean): void {
  settingsNote.textContent = works
    ? 'Changes are saved on this device.'
    : "This browser isn't letting the pond save, so changes last until you leave.";
}

/** True while the last change couldn't be saved, even if storage works again since. */
let changeLost = false;

/** Saves the pond as it is now. Only call it after a change, or it could undo one from another tab. */
function save(): void {
  const settings: Settings = { koi: school.length, weather, rain: raining, plants, colours: choices };
  changeLost = !saveSettings(storage, settings);
  showSaveNote(!changeLost);
}

function setPlants(next: GardenAmounts): void {
  plants = next;
  for (const plant of PLANTS) {
    plantControls[plant].slider.value = String(next[plant]);
    plantControls[plant].value.textContent = String(next[plant]);
  }
  plantGarden();
}

/** Names each family in the menu with how many are in the pond, since a pick only shows on those. */
function showFamilyCounts(): void {
  for (const option of familySelect.options) {
    const count = looks.filter((koi) => koi.family === option.value).length;
    option.textContent = `${FAMILY_NAMES[option.value as KoiFamily]} (${count === 0 ? 'none here now' : `${count} here`})`;
  }
}

/** Sets the colour pickers to the colours in use. */
function showColours(): void {
  familySelect.value = shownFamily;
  for (const part of KOI_PARTS) koiPickers[part].value = rgbToHex(familyColours[shownFamily][part]);
  koiPickers.marking.disabled = !hasMarkings(shownFamily);
  const { water } = weatherLook(choices, weather);
  for (const part of WATER_PARTS) waterPickers[part].value = rgbToHex(water[part]);
  waterWeather.textContent = WEATHER_NAMES[weather];
}

/** Puts new colour picks on the pond at once. */
function setChoices(next: ColourChoices): void {
  choices = next;
  familyColours = allKoiColours();
  const to = weatherLook(choices, weather);
  // Mid-fade, head for the new colours; otherwise show them on the next frame.
  if (fade) fade.to = to;
  else fade = { from: look, to, startMs: performance.now() - WEATHER_FADE_MS };
  showColours();
}

function setSettingsOpen(open: boolean): void {
  // Don't leave keyboard focus inside a panel that is about to disappear.
  if (!open && settingsPanel.contains(document.activeElement)) settingsButton.focus();
  settingsPanel.hidden = !open;
  settingsButton.setAttribute('aria-expanded', String(open));
  if (open) showSaveNote(!changeLost && canSave(storage));
}

function resetEverything(): void {
  const defaults = defaultSettings();
  setKoiCount(defaults.koi);
  setWeather(defaults.weather);
  setRain(defaults.rain);
  setPlants(defaults.plants);
  setChoices(defaults.colours);
  save();
}

function scatter(): void {
  const middle = { x: bounds.width / 2, y: bounds.height / 2 };
  for (const koi of school) scatterKoi(koi, middle, Math.random);
  scatterMinnows(minnows, middle, Math.random);
}

function run(action: Action): void {
  switch (action) {
    case 'ambient':
      applyUi(toggleAmbient(ui));
      break;
    case 'hide':
      applyUi(toggleHidden(ui));
      break;
    case 'scatter':
      scatter();
      break;
    case 'more':
      setKoiCount(school.length + 1);
      save();
      break;
    case 'fewer':
      setKoiCount(school.length - 1);
      save();
      break;
    case 'weather':
      setWeather(nextWeather(weather));
      save();
      break;
    case 'feed':
      // From the button or key there is no point to aim at, so pick one.
      feed({ x: Math.random() * bounds.width, y: Math.random() * bounds.height });
      break;
    case 'rain':
      setRain(!raining);
      save();
      break;
    case 'sound':
      if (canPlay()) setSound(!soundOn);
      break;
    case 'settings':
      // With the bar hidden, bring it back too: the panel belongs to it.
      if (ui.hidden) applyUi(showUi());
      setSettingsOpen(Boolean(settingsPanel.hidden));
      break;
  }
}

ambientButton.addEventListener('click', () => run('ambient'));
hideButton.addEventListener('click', () => run('hide'));
scatterButton.addEventListener('click', () => run('scatter'));
feedButton.addEventListener('click', () => run('feed'));
soundButton.disabled = !canPlay();
soundButton.addEventListener('click', () => run('sound'));
rainButton.addEventListener('click', () => run('rain'));
fewerButton.addEventListener('click', () => run('fewer'));
moreButton.addEventListener('click', () => run('more'));
settingsButton.addEventListener('click', () => run('settings'));
resetButton.addEventListener('click', resetEverything);
resetColoursButton.addEventListener('click', () => {
  setChoices(noChoices());
  save();
});

for (const family of KOI_FAMILIES) {
  const option = document.createElement('option');
  option.value = family;
  familySelect.append(option);
}
familySelect.addEventListener('change', () => {
  shownFamily = KOI_FAMILIES.find((family) => family === familySelect.value) ?? shownFamily;
  showColours();
});
for (const part of KOI_PARTS) {
  koiPickers[part].addEventListener('input', () => {
    const hex = parseHex(koiPickers[part].value);
    if (!hex) return;
    setChoices(chooseKoiColour(choices, shownFamily, part, hex));
    save();
  });
}
for (const part of WATER_PARTS) {
  waterPickers[part].addEventListener('input', () => {
    const hex = parseHex(waterPickers[part].value);
    if (!hex) return;
    setChoices(chooseWaterColour(choices, weather, part, hex));
    save();
  });
}

for (const plant of PLANTS) {
  const { slider } = plantControls[plant];
  const { min, max, step } = PLANT_RANGES[plant];
  slider.min = String(min);
  slider.max = String(max);
  slider.step = String(step);
  slider.addEventListener('input', () => {
    setPlants({ ...plants, [plant]: clampPlant(plant, slider.valueAsNumber) });
    save();
  });
}

for (const preset of WEATHERS) {
  const option = document.createElement('option');
  option.value = preset;
  option.textContent = WEATHER_NAMES[preset];
  weatherSelect.append(option);
}
weatherSelect.value = weather;
weatherSelect.addEventListener('change', () => {
  const chosen = parseWeather(weatherSelect.value);
  if (!chosen) return;
  setWeather(chosen);
  save();
});

function focusOf(target: EventTarget | null): Focus {
  if (target === weatherSelect) return 'weather-menu';
  if (target instanceof HTMLSelectElement) return 'menu';
  if (target instanceof HTMLButtonElement) return 'button';
  if (target instanceof HTMLInputElement && target.type === 'color') return 'button';
  return 'page';
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !settingsPanel.hidden) {
    setSettingsOpen(false);
    return;
  }
  const action = actionForKey(event, focusOf(event.target));
  if (!action) return;
  event.preventDefault();
  run(action);
});

// A tap on the pond feeds the koi there. With the bar hidden there's no button
// to bring it back, so then the tap does that instead. 'click' rather than
// 'pointerdown', because the browser doesn't send it for a swipe or a pinch.
canvas.addEventListener('click', (event) => {
  if (ui.hidden) applyUi(showUi());
  else feed(screenToPond(event.clientX, event.clientY, canvas.getBoundingClientRect(), canvas));
});

document.addEventListener('fullscreenchange', () => {
  // Leaving fullscreen (Esc, or the browser's own button) ends Ambient mode.
  if (!document.fullscreenElement && ui.ambient) applyUi(showUi());
});

/** Suits the pond to the visitor's motion setting: still rain, and no feeding, if they ask for less. */
function applyMotionSetting(): void {
  motionApplied = reducedMotion.matches;
  feedButton.disabled = reducedMotion.matches;
  if (reducedMotion.matches) food.length = 0;
  setRain(raining);
}

applyMotionSetting();

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  // Browsers stop animation frames in background tabs; start timing afresh on return.
  if (document.hidden) return;
  lastFrameMs = performance.now();
  // The sound plays on in the background, but phones may have paused it.
  player?.wake();
});

resize();
setPlants(saved.plants);
showColours();
setKoiCount(saved.koi);
minnows = createMinnows(Math.random, bounds);
requestAnimationFrame(frame);

/** Whether this browser opted out of the visit count, after flipping that if the address asks to. */
function optedOut(): boolean {
  const skipped = isSkipped(window.location.hash, storage);
  // Clear the request from the address, or a reload would flip the choice back.
  if (window.location.hash === TOGGLE) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return skipped;
}

// Adding it to the address of an open page doesn't reload it.
window.addEventListener('hashchange', optedOut);

// Count this visit (see visits.ts). It's an image request, so it can't slow or break the pond.
const visit = visitUrl(window.location.host, document.referrer, optedOut());
if (visit) new Image().src = visit;
