export const CELL = 2;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LEVEL = 35;
const DRIFT = 0.2;
const SPEED = 0.25;
const CLOUD = 24;
const MIN_LUM = 8;
const EXPOSURE = 1.2;
const SATURATION = 1.25;

export interface DotScreen {
  readonly color: Float32Array;
  readonly flowA: Float32Array;
  readonly flowB: Float32Array;
  readonly lum: Float32Array;
  readonly pixels: ImageData;
  readonly threshold: Float32Array;
}

const smoothstep = (value: number) => value * value * (3 - 2 * value);

const hash = (x: number, y: number, seed: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43_758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

const cloud = (x: number, y: number, seed: number) => {
  const gx = x / CLOUD;
  const gy = y / CLOUD;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = smoothstep(gx - ix);
  const fy = smoothstep(gy - iy);
  const top = hash(ix, iy, seed) * (1 - fx) + hash(ix + 1, iy, seed) * fx;
  const bottom =
    hash(ix, iy + 1, seed) * (1 - fx) + hash(ix + 1, iy + 1, seed) * fx;
  return top * (1 - fy) + bottom * fy;
};

export type DotSource = (
  context: OffscreenCanvasRenderingContext2D,
  cols: number,
  rows: number
) => void;

export const coverImage =
  (image: HTMLImageElement): DotSource =>
  (context, cols, rows) => {
    const scale = Math.max(
      cols / image.naturalWidth,
      rows / image.naturalHeight
    );
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (cols - w) / 2, (rows - h) / 2, w, h);
  };

const sampleCells = (source: DotSource, width: number, height: number) => {
  const cols = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const context = new OffscreenCanvas(cols, rows).getContext("2d", {
    willReadFrequently: true,
  });
  if (context === null) {
    return null;
  }
  source(context, cols, rows);
  return context.getImageData(0, 0, cols, rows);
};

export const createDotScreen = (
  source: DotSource,
  width: number,
  height: number
): DotScreen | null => {
  const cells = sampleCells(source, width, height);
  if (cells === null) {
    return null;
  }
  const count = cells.width * cells.height;
  const screen = {
    color: new Float32Array(count * 3),
    flowA: new Float32Array(count),
    flowB: new Float32Array(count),
    lum: new Float32Array(count),
    pixels: new ImageData(cells.width, cells.height),
    threshold: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const x = i % cells.width;
    const y = Math.floor(i / cells.width);
    const rgb = cells.data.subarray(i * 4, i * 4 + 3);
    const lum =
      0.2126 * (rgb[0] ?? 0) + 0.7152 * (rgb[1] ?? 0) + 0.0722 * (rgb[2] ?? 0);
    const hue = 1 / Math.max(lum, MIN_LUM);
    for (let c = 0; c < 3; c++) {
      const chroma = lum + ((rgb[c] ?? 0) - lum) * SATURATION;
      screen.color[i * 3 + c] = Math.max(0, chroma * hue);
    }
    screen.lum[i] = (lum * EXPOSURE) / LEVEL;
    screen.threshold[i] = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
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
  for (let i = 0; i < screen.threshold.length; i++) {
    const offset =
      (screen.threshold[i] ?? 0) +
      a * (screen.flowA[i] ?? 0) +
      b * (screen.flowB[i] ?? 0);
    const lum = Math.floor((screen.lum[i] ?? 0) + offset) * LEVEL;
    for (let c = 0; c < 3; c++) {
      out[i * 4 + c] = (screen.color[i * 3 + c] ?? 0) * lum;
    }
  }
  return screen.pixels;
};
