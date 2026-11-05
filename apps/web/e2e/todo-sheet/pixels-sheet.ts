import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import type { SpecBox } from "../design/artboards";
import { comparePixels, type PixelReport } from "../design/compare";
import { normalizeColor } from "../design/styles";
import { DOCS_DIR } from "./compare-sheet";

const CHANNELS = 4;
const MAX = 255;
const HEX_RADIX = 16;

const rgbOf = (color: string) => {
  const hex = normalizeColor(color).slice(1, 7);
  const channel = (at: number) =>
    Number.parseInt(hex.slice(at, at + 2), HEX_RADIX);
  return [channel(0), channel(2), channel(4)] as const;
};

/* Paper exports the sheet without its panel fill, so the reference is flattened onto the theme's panel colour first. */
const flatten = (png: Buffer, panel: string): Buffer => {
  const image = PNG.sync.read(png);
  const [r, g, b] = rgbOf(panel);
  for (let at = 0; at < image.data.length; at += CHANNELS) {
    const alpha = (image.data[at + 3] ?? 0) / MAX;
    const mix = (value: number | undefined, base: number) =>
      Math.round((value ?? 0) * alpha + base * (1 - alpha));
    image.data[at] = mix(image.data[at], r);
    image.data[at + 1] = mix(image.data[at + 1], g);
    image.data[at + 2] = mix(image.data[at + 2], b);
    image.data[at + 3] = MAX;
  }
  return PNG.sync.write(image);
};

const referencePath = (slug: string) => `${DOCS_DIR}2x/${slug}@2x.png`;

export const compareSheetPixels = (
  slug: string,
  capture: Buffer,
  panel: string,
  textRects: readonly SpecBox[]
): {
  readonly diffPng: Buffer;
  readonly report: PixelReport;
  readonly reference: Buffer;
} => {
  const reference = flatten(readFileSync(referencePath(slug)), panel);
  const { diffPng, report } = comparePixels(reference, capture, textRects, 2);
  return { diffPng, report, reference };
};
