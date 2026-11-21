export const DOT_PITCH = 4;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DARK_SHADE = 0.38;
const LIGHT_SHADE = 1.75;
const LIGHT_LIFT = 10;
const DARK_DENSITY = 0.66;
const LIGHT_DENSITY = 0.4;
const SOFTNESS = 0.2;
const DRIFT = 0.42;
const SPEED = 0.6;
const CLOUD = 12;

export interface DotScreen {
  readonly dark: Float32Array;
  readonly darkColor: Uint8ClampedArray;
  readonly flowA: Float32Array;
  readonly flowB: Float32Array;
  readonly light: Float32Array;
  readonly lightColor: Uint8ClampedArray;
  readonly pixels: ImageData;
  readonly threshold: Float32Array;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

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
  const cols = Math.ceil(width / DOT_PITCH);
  const rows = Math.ceil(height / DOT_PITCH);
  const context = new OffscreenCanvas(cols, rows).getContext("2d", {
    willReadFrequently: true,
  });
  if (context === null) {
    return null;
  }
  const scale =
    Math.max(width / image.naturalWidth, height / image.naturalHeight) /
    DOT_PITCH;
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    (width / DOT_PITCH - w) / 2,
    (height / DOT_PITCH - h) / 2,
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
    dark: new Float32Array(count),
    darkColor: new Uint8ClampedArray(count * 3),
    light: new Float32Array(count),
    lightColor: new Uint8ClampedArray(count * 3),
    flowA: new Float32Array(count),
    flowB: new Float32Array(count),
    pixels: new ImageData(cells.width, cells.height),
    threshold: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const [r = 0, g = 0, b = 0] = cells.data.subarray(i * 4, i * 4 + 3);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const x = i % cells.width;
    const y = Math.floor(i / cells.width);
    screen.dark[i] = DARK_DENSITY * smoothstep(0.04, 0.24, lum);
    screen.light[i] = LIGHT_DENSITY * (1 - smoothstep(0.02, 0.1, lum));
    screen.darkColor.set(
      [r * DARK_SHADE, g * DARK_SHADE, b * DARK_SHADE],
      i * 3
    );
    screen.lightColor.set(
      [r, g, b].map((channel) => channel * LIGHT_SHADE + LIGHT_LIFT),
      i * 3
    );
    screen.threshold[i] = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
    screen.flowA[i] = cloud(x, y, 1);
    screen.flowB[i] = cloud(x, y, 2);
  }
  return screen;
};

export const paintDotScreen = (screen: DotScreen, seconds: number) => {
  const out = screen.pixels.data;
  const a = DRIFT * Math.cos(seconds * SPEED);
  const b = DRIFT * Math.sin(seconds * SPEED);
  for (let i = 0; i < screen.threshold.length; i++) {
    const level =
      (screen.threshold[i] ?? 0) +
      a * (screen.flowA[i] ?? 0) +
      b * (screen.flowB[i] ?? 0);
    const dark = clamp(((screen.dark[i] ?? 0) - level) / SOFTNESS);
    const light = clamp((level - 1 + (screen.light[i] ?? 0)) / SOFTNESS);
    const color = dark > 0 ? screen.darkColor : screen.lightColor;
    out.set(color.subarray(i * 3, i * 3 + 3), i * 4);
    out[i * 4 + 3] = Math.max(dark, light) * 255;
  }
  return screen.pixels;
};
