export type Rgb = readonly [number, number, number];

/* Light-theme --avatar-* tokens in packages/ui/src/styles/theme.css; picture-tones.test.ts keeps them equal. */
export const PICTURE_TONES = {
  rose: [180, 77, 69],
  cobalt: [68, 113, 208],
  leaf: [90, 171, 107],
  gold: [224, 160, 51],
  pink: [206, 116, 146],
  teal: [62, 142, 126],
} as const satisfies Record<string, Rgb>;

export const BLACK: Rgb = [0, 0, 0];
export const WHITE: Rgb = [255, 255, 255];

export const mix = (from: Rgb, to: Rgb, amount: number): Rgb => [
  Math.round(from[0] + (to[0] - from[0]) * amount),
  Math.round(from[1] + (to[1] - from[1]) * amount),
  Math.round(from[2] + (to[2] - from[2]) * amount),
];
