import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import type { SpecBox } from "../design/artboards";
import { comparePixels, type PixelReport } from "../design/compare";
import { normalizeColor } from "../design/styles";

const V2_DIR = new URL(
  "../../../../docs/design/todo-sheet-v2/",
  import.meta.url
).pathname;

const CHANNELS = 4;
const MAX = 255;
const HEX_RADIX = 16;
const SCALE = 2;
/* Boards include the 34px channel tab strip, which belongs to the app shell rather than the Todo tab. */
const TAB_STRIP = 34;

const rgbOf = (color: string) => {
  const hex = normalizeColor(color).slice(1, 7);
  const channel = (at: number) =>
    Number.parseInt(hex.slice(at, at + 2), HEX_RADIX);
  return [channel(0), channel(2), channel(4)] as const;
};

const frameOf = (
  png: Buffer,
  panel: string,
  width: number,
  height: number
): Buffer => {
  const source = PNG.sync.read(png);
  const out = new PNG({ width: width * SCALE, height: height * SCALE });
  const [r, g, b] = rgbOf(panel);
  const top = TAB_STRIP * SCALE;
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const from = ((y + top) * source.width + x) * CHANNELS;
      const to = (y * out.width + x) * CHANNELS;
      const inside = y + top < source.height && x < source.width;
      const alpha = inside ? (source.data[from + 3] ?? 0) / MAX : 0;
      const mix = (value: number | undefined, base: number) =>
        Math.round((value ?? 0) * alpha + base * (1 - alpha));
      out.data[to] = mix(source.data[from], r);
      out.data[to + 1] = mix(source.data[from + 1], g);
      out.data[to + 2] = mix(source.data[from + 2], b);
      out.data[to + 3] = MAX;
    }
  }
  return PNG.sync.write(out);
};

export const compareSheetPixels = ({
  capture,
  height,
  panel,
  reference,
  textRects,
  width,
}: {
  readonly capture: Buffer;
  readonly height: number;
  readonly panel: string;
  readonly reference: string;
  readonly textRects: readonly SpecBox[];
  readonly width: number;
}): {
  readonly diffPng: Buffer;
  readonly report: PixelReport;
  readonly reference: Buffer;
} => {
  const cropped = frameOf(
    readFileSync(`${V2_DIR}2x/${reference}@2x.png`),
    panel,
    width,
    height
  );
  const { diffPng, report } = comparePixels(cropped, capture, textRects, SCALE);
  return { diffPng, report, reference: cropped };
};
