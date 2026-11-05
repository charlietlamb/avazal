import { describe, expect, test } from "bun:test";
import { progressScale } from "@avazal/ui/lib/progress-scale";

describe("progressScale", () => {
  test("scales the fill by a share between 0 and 1", () => {
    expect(progressScale(0)).toBe("scaleX(0)");
    expect(progressScale(0.42)).toBe("scaleX(0.42)");
    expect(progressScale(1)).toBe("scaleX(1)");
  });

  test("clamps shares outside the track", () => {
    expect(progressScale(-0.5)).toBe("scaleX(0)");
    expect(progressScale(1.7)).toBe("scaleX(1)");
  });
});
