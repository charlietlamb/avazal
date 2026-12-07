import jpeg from "jpeg-js";
import { PNG } from "pngjs";

export type PhotoPrint =
  | { readonly kind: "custom"; readonly hash: string }
  | { readonly kind: "generic" };

interface Raster {
  readonly data: Uint8Array;
  readonly height: number;
  readonly width: number;
}

const HASH_WIDTH = 9;
const HASH_HEIGHT = 8;
const COLOUR_BITS = 5;
const FLAT_COLOURS = 4;
const FLAT_SHARE = 0.9;
const MAX_PIXELS = 4_000_000;

const isPng = (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50;
const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8;

const pngPixels = (bytes: Uint8Array) => {
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return bytes.length < 24
    ? Number.POSITIVE_INFINITY
    : header.getUint32(16) * header.getUint32(20);
};

const decode = (bytes: Uint8Array): Raster | undefined => {
  try {
    if (isPng(bytes) && pngPixels(bytes) <= MAX_PIXELS) {
      return PNG.sync.read(Buffer.from(bytes));
    }
    if (isJpeg(bytes)) {
      return jpeg.decode(bytes, {
        useTArray: true,
        formatAsRGBA: true,
        maxResolutionInMP: MAX_PIXELS / 1_000_000,
        maxMemoryUsageInMB: 64,
      });
    }
  } catch {
    return;
  }
};

const rgbAt = ({ data }: Raster, pixel: number) => {
  const alpha = data[pixel * 4 + 3] / 255;
  return [0, 1, 2].map(
    (channel) => data[pixel * 4 + channel] * alpha + 255 * (1 - alpha)
  );
};

const isFlat = (raster: Raster) => {
  const pixels = raster.width * raster.height;
  const counts = new Map<string, number>();
  const step = 2 ** (8 - COLOUR_BITS);
  for (let pixel = 0; pixel < pixels; pixel++) {
    const key = rgbAt(raster, pixel)
      .map((value) => Math.floor(Math.round(value) / step))
      .join(",");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const top = [...counts.values()]
    .toSorted((left, right) => right - left)
    .slice(0, FLAT_COLOURS)
    .reduce((sum, count) => sum + count, 0);
  return top / pixels >= FLAT_SHARE;
};

const luma = (raster: Raster, pixel: number) => {
  const [red, green, blue] = rgbAt(raster, pixel);
  return 0.299 * red + 0.587 * green + 0.114 * blue;
};

const shrink = (raster: Raster) => {
  const cells = Array.from({ length: HASH_WIDTH * HASH_HEIGHT }, () => ({
    sum: 0,
    count: 0,
  }));
  for (let y = 0; y < raster.height; y++) {
    const row = Math.floor((y * HASH_HEIGHT) / raster.height);
    for (let x = 0; x < raster.width; x++) {
      const cell =
        cells[row * HASH_WIDTH + Math.floor((x * HASH_WIDTH) / raster.width)];
      cell.sum += luma(raster, y * raster.width + x);
      cell.count++;
    }
  }
  return cells.map(({ sum, count }) => sum / Math.max(count, 1));
};

const differenceHash = (raster: Raster) => {
  const grey = shrink(raster);
  const bits = Array.from({ length: HASH_HEIGHT }, (_, y) =>
    Array.from({ length: HASH_WIDTH - 1 }, (__, x) => {
      const at = y * HASH_WIDTH + x;
      return grey[at] < grey[at + 1] ? "1" : "0";
    }).join("")
  ).join("");
  return BigInt(`0b${bits}`).toString(16).padStart(16, "0");
};

const binaryOf = (hex: string) =>
  BigInt(`0x${hex}`)
    .toString(2)
    .padStart(hex.length * 4, "0");

export const photoPrint = (bytes: Uint8Array): PhotoPrint | undefined => {
  const raster = decode(bytes);
  if (
    raster === undefined ||
    raster.width * raster.height === 0 ||
    raster.width * raster.height > MAX_PIXELS
  ) {
    return;
  }
  return isFlat(raster)
    ? { kind: "generic" }
    : { kind: "custom", hash: differenceHash(raster) };
};

export const photoDistance = (left: string, right: string) => {
  const [one, two] = [binaryOf(left), binaryOf(right)];
  return [...one].filter((bit, index) => bit !== two[index]).length;
};
