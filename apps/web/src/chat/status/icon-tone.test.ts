import { describe, expect, test } from "bun:test";
import { iconTone, needsBacking } from "@/chat/status/icon-tone";

const icon = (
  pixel: readonly [number, number, number, number],
  share: number
) => {
  const size = 100;
  const pixels = new Uint8ClampedArray(size * 4);
  for (let index = 0; index < size * share; index += 1) {
    pixels.set(pixel, index * 4);
  }
  return pixels;
};

describe("icon tone", () => {
  test("a black logo on transparency is dark and needs a backing in dark mode", () => {
    const tone = iconTone(icon([20, 20, 20, 255], 0.5));
    expect(tone).toBe("dark");
    expect([needsBacking(tone, "dark"), needsBacking(tone, "light")]).toEqual([
      true,
      false,
    ]);
  });

  test("a white logo on transparency is light", () => {
    expect(iconTone(icon([250, 250, 250, 255], 0.4))).toBe("light");
  });

  test("coloured or fully opaque icons are left alone", () => {
    expect(iconTone(icon([99, 91, 255, 255], 0.5))).toBe("mixed");
    expect(iconTone(icon([10, 10, 10, 255], 1))).toBe("mixed");
    expect(iconTone(icon([0, 0, 0, 0], 1))).toBe("mixed");
  });
});
