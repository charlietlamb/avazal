export interface BackdropTone {
  readonly busy: number;
  readonly luminance: number;
}

export interface BackdropLook {
  readonly scheme: "dark" | "light" | null;
  readonly veil: number;
}

const GRID = 32;
const REGION = { height: 10, width: 16, x: 8, y: 8 };
const PIVOT = 0.18;
const FLOOR = 0.05;
const HEADROOM = Math.log((PIVOT + FLOOR) / FLOOR);
const BUSY = 3;
const QUIET = 0.15;
const UNKNOWN = 0.7;

const linear = (channel: number) => {
  const value = channel / 255;
  return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

export const measureTone = async (
  source: ImageBitmapSource
): Promise<BackdropTone> => {
  const bitmap = await createImageBitmap(source, {
    resizeHeight: GRID,
    resizeQuality: "medium",
    resizeWidth: GRID,
  });
  const context = new OffscreenCanvas(GRID, GRID).getContext("2d");
  context?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = context?.getImageData(
    REGION.x,
    REGION.y,
    REGION.width,
    REGION.height
  ).data;
  const values: number[] = [];
  for (let index = 0; index < (pixels?.length ?? 0); index += 4) {
    values.push(
      0.2126 * linear(pixels?.[index] ?? 0) +
        0.7152 * linear(pixels?.[index + 1] ?? 0) +
        0.0722 * linear(pixels?.[index + 2] ?? 0)
    );
  }
  const luminance =
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - luminance) ** 2, 0) /
    values.length;
  return { busy: Math.sqrt(variance), luminance };
};

export const backdropLook = (tone: BackdropTone | null): BackdropLook => {
  if (tone === null) {
    return { scheme: null, veil: UNKNOWN };
  }
  const margin =
    Math.abs(Math.log((tone.luminance + FLOOR) / (PIVOT + FLOOR))) / HEADROOM;
  return {
    scheme: tone.luminance > PIVOT ? "light" : "dark",
    veil: Math.min(1, Math.max(QUIET, 1 - margin + tone.busy * BUSY)),
  };
};
