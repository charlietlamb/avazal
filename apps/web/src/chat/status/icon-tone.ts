import type { LinkIconScheme } from "@/chat/media/links/link-media";

export type IconTone = "dark" | "light" | "mixed";

const VISIBLE_ALPHA = 128;
const DARK_LUMINANCE = 0.3;
const LIGHT_LUMINANCE = 0.85;
const MIN_TRANSPARENT = 0.15;
const CHANNELS = 4;

const luminance = (red: number, green: number, blue: number) =>
  (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;

export const iconTone = (pixels: Uint8ClampedArray): IconTone => {
  let visible = 0;
  let total = 0;
  for (let index = 0; index < pixels.length; index += CHANNELS) {
    if ((pixels[index + 3] ?? 0) >= VISIBLE_ALPHA) {
      visible += 1;
      total += luminance(
        pixels[index] ?? 0,
        pixels[index + 1] ?? 0,
        pixels[index + 2] ?? 0
      );
    }
  }
  const count = pixels.length / CHANNELS;
  if (visible === 0 || 1 - visible / count < MIN_TRANSPARENT) {
    return "mixed";
  }
  const average = total / visible;
  if (average < DARK_LUMINANCE) {
    return "dark";
  }
  return average > LIGHT_LUMINANCE ? "light" : "mixed";
};

export const needsBacking = (tone: IconTone, scheme: LinkIconScheme) =>
  tone === scheme;
