import type { IdentityPicture } from "@avazal/schema/agents/identity";
import { PNG } from "pngjs";
import { type Field, PICTURE_SHAPES } from "./picture-shapes";
import { BLACK, mix, PICTURE_TONES, type Rgb, WHITE } from "./picture-tones";
import { randomFrom } from "./seeded-random";

type Random = () => number;
type Tones = readonly [Rgb, Rgb, Rgb];

const TARGET_PX = 256;
const GRAINS = [16, 20, 24, 28] as const;

const bayer = (size: number): number[][] => {
  if (size === 1) {
    return [[0]];
  }
  const half = bayer(size / 2);
  return [
    ...half.map((row) => [
      ...row.map((v) => v * 4),
      ...row.map((v) => v * 4 + 2),
    ]),
    ...half.map((row) => [
      ...row.map((v) => v * 4 + 3),
      ...row.map((v) => v * 4 + 1),
    ]),
  ];
};

const MATRICES = [bayer(2), bayer(4), bayer(8)];

const PALETTES: readonly ((tones: Tones) => readonly Rgb[])[] = [
  ([first, second]) => [mix(first, BLACK, 0.62), mix(second, WHITE, 0.4)],
  ([first, second, third]) => [
    mix(first, BLACK, 0.66),
    second,
    mix(third, WHITE, 0.55),
  ],
  ([first]) => [mix(first, BLACK, 0.84), mix(WHITE, first, 0.08)],
  ([first]) => [first, mix(first, WHITE, 0.78)],
];

const pick = <T>(random: Random, items: readonly T[]): T =>
  items[Math.floor(random() * items.length)] as T;

const tonesOf = (random: Random): Tones => {
  const [first, second, third] = Object.values(PICTURE_TONES)
    .map((tone) => ({ tone, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.tone);
  return [first, second, third] as Tones;
};

const levelOf = (light: number, steps: number, threshold: number) => {
  const level = light * steps;
  const floor = Math.floor(level);
  return Math.min(steps, floor + (level - floor > threshold ? 1 : 0));
};

const fill = (
  png: PNG,
  column: number,
  row: number,
  scale: number,
  rgb: Rgb
) => {
  for (let y = row * scale; y < (row + 1) * scale; y++) {
    for (let x = column * scale; x < (column + 1) * scale; x++) {
      const offset = (y * png.width + x) * 4;
      png.data[offset] = rgb[0];
      png.data[offset + 1] = rgb[1];
      png.data[offset + 2] = rgb[2];
      png.data[offset + 3] = 255;
    }
  }
};

const raster = (
  field: Field,
  matrix: readonly number[][],
  cells: number,
  colors: readonly Rgb[]
) => {
  const scale = Math.ceil(TARGET_PX / cells);
  const png = new PNG({ width: cells * scale, height: cells * scale });
  const size = matrix.length;
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const light = field((column + 0.5) / cells, (row + 0.5) / cells);
      const threshold = (matrix[row % size][column % size] + 0.5) / size ** 2;
      fill(
        png,
        column,
        row,
        scale,
        colors[levelOf(light, colors.length - 1, threshold)]
      );
    }
  }
  return png;
};

export const renderPicture = (picture: IdentityPicture): Uint8Array => {
  const random = randomFrom(picture);
  const field = pick(random, PICTURE_SHAPES)(random);
  const matrix = pick(random, MATRICES);
  const cells = pick(random, GRAINS);
  const colors = pick(random, PALETTES)(tonesOf(random));
  return PNG.sync.write(raster(field, matrix, cells, colors));
};
