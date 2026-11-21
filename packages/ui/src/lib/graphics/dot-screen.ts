export const CELL = 2;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const STEP = 0.14;
const EXPOSURE = 1.2;
const CHECKER = 0.05;
const DARK = 0.48;
const LIGHT = 0.22;
const SOFTNESS = 0.06;
const DRIFT = 0.6;
const SPEED = 0.25;
const CLOUD = 24;
const MAX_GAIN = 3;

export interface DotScreen {
  readonly color: Uint8ClampedArray;
  readonly darkAt: Float32Array;
  readonly darkGain: Float32Array;
  readonly flowA: Float32Array;
  readonly flowB: Float32Array;
  readonly lightAt: Float32Array;
  readonly lightGain: Float32Array;
  readonly pixels: ImageData;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const bayer = (x: number, y: number) =>
  ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;

const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

const hash = (x: number, y: number, seed: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43_758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

const cloud = (x: number, y: number, seed: number) => {
  const gx = x / CLOUD;
  const gy = y / CLOUD;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = smoothstep(0, 1, gx - ix);
  const fy = smoothstep(0, 1, gy - iy);
  const top = hash(ix, iy, seed) * (1 - fx) + hash(ix + 1, iy, seed) * fx;
  const bottom =
    hash(ix, iy + 1, seed) * (1 - fx) + hash(ix + 1, iy + 1, seed) * fx;
  return top * (1 - fy) + bottom * fy;
};

const sampleCells = (
  image: HTMLImageElement,
  width: number,
  height: number
) => {
  const cols = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const context = new OffscreenCanvas(cols, rows).getContext("2d", {
    willReadFrequently: true,
  });
  if (context === null) {
    return null;
  }
  const scale =
    Math.max(width / image.naturalWidth, height / image.naturalHeight) / CELL;
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    (width / CELL - w) / 2,
    (height / CELL - h) / 2,
    w,
    h
  );
  return context.getImageData(0, 0, cols, rows);
};

export const createDotScreen = (
  image: HTMLImageElement,
  width: number,
  height: number
): DotScreen | null => {
  const cells = sampleCells(image, width, height);
  if (cells === null) {
    return null;
  }
  const count = cells.width * cells.height;
  const screen = {
    color: new Uint8ClampedArray(count * 3),
    darkAt: new Float32Array(count),
    darkGain: new Float32Array(count),
    flowA: new Float32Array(count),
    flowB: new Float32Array(count),
    lightAt: new Float32Array(count),
    lightGain: new Float32Array(count),
    pixels: new ImageData(cells.width, cells.height),
  };
  for (let i = 0; i < count; i++) {
    const x = i % cells.width;
    const y = Math.floor(i / cells.width);
    const exposure = EXPOSURE * ((x + y) % 2 === 0 ? 1 + CHECKER : 1 - CHECKER);
    const [r = 0, g = 0, b = 0] = [
      ...cells.data.subarray(i * 4, i * 4 + 3),
    ].map((channel) => channel * exposure);
    const lum = Math.max((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 0.01);
    screen.color.set([r, g, b], i * 3);
    screen.darkGain[i] = Math.max(0, lum - STEP) / lum - 1;
    screen.lightGain[i] = Math.min(MAX_GAIN, (lum + STEP) / lum) - 1;
    screen.darkAt[i] = bayer(x, y);
    screen.lightAt[i] = bayer(x + 1, y);
    screen.flowA[i] = cloud(x, y, 1);
    screen.flowB[i] = cloud(x, y, 2);
  }
  screen.pixels.data.fill(255);
  return screen;
};

export const paintDotScreen = (screen: DotScreen, seconds: number) => {
  const out = screen.pixels.data;
  const a = DRIFT * Math.cos(seconds * SPEED);
  const b = DRIFT * Math.sin(seconds * SPEED);
  for (let i = 0; i < screen.darkAt.length; i++) {
    const strength = clamp(
      0.5 + a * (screen.flowA[i] ?? 0) + b * (screen.flowB[i] ?? 0)
    );
    const dark = clamp((strength * DARK - (screen.darkAt[i] ?? 1)) / SOFTNESS);
    const light = clamp(
      (strength * LIGHT - (screen.lightAt[i] ?? 1)) / SOFTNESS
    );
    const gain =
      1 + dark * (screen.darkGain[i] ?? 0) + light * (screen.lightGain[i] ?? 0);
    for (let c = 0; c < 3; c++) {
      out[i * 4 + c] = (screen.color[i * 3 + c] ?? 0) * gain;
    }
  }
  return screen.pixels;
};
