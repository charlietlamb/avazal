export const DOT_PITCH = 4;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DARK = 0x8a_00_00_00;
const LIGHT = 0x0f_ff_ff_ff;
const DARK_DENSITY = 0.55;
const LIGHT_DENSITY = 0.4;
const TWINKLE = 0.06;
const SPEED = 0.35;

export interface DotScreen {
  readonly dark: Float32Array;
  readonly light: Float32Array;
  readonly phase: Float32Array;
  readonly pixels: ImageData;
  readonly threshold: Float32Array;
}

const smoothstep = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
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
    light: new Float32Array(count),
    phase: new Float32Array(count),
    pixels: new ImageData(cells.width, cells.height),
    threshold: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const [r = 0, g = 0, b = 0] = cells.data.subarray(i * 4, i * 4 + 3);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const x = i % cells.width;
    const y = Math.floor(i / cells.width);
    screen.dark[i] = DARK_DENSITY * smoothstep(0.06, 0.3, lum);
    screen.light[i] = LIGHT_DENSITY * (1 - smoothstep(0.02, 0.1, lum));
    screen.threshold[i] = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
    screen.phase[i] = Math.random() * Math.PI * 2;
  }
  return screen;
};

export const paintDotScreen = (screen: DotScreen, seconds: number) => {
  const out = new Uint32Array(screen.pixels.data.buffer);
  for (let i = 0; i < out.length; i++) {
    const level =
      (screen.threshold[i] ?? 0) +
      TWINKLE * Math.sin(seconds * SPEED + (screen.phase[i] ?? 0));
    let pixel = 0;
    if (level < (screen.dark[i] ?? 0)) {
      pixel = DARK;
    } else if (level > 1 - (screen.light[i] ?? 0)) {
      pixel = LIGHT;
    }
    out[i] = pixel;
  }
  return screen.pixels;
};
