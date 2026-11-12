import { describe, expect, test } from "bun:test";
import { PICTURE_TONES } from "./picture-tones";

const THEME = new URL("../../../../ui/src/styles/theme.css", import.meta.url);

const rgbOf = (hex: string) => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

describe("PICTURE_TONES", () => {
  test("match the light avatar tokens", async () => {
    const theme = await Bun.file(THEME).text();
    for (const [name, rgb] of Object.entries(PICTURE_TONES)) {
      const token = theme.match(
        new RegExp(`--avatar-${name}: (#[0-9a-f]{6});`)
      );
      expect(token?.[1] === undefined ? null : rgbOf(token[1])).toEqual([
        ...rgb,
      ]);
    }
  });
});
