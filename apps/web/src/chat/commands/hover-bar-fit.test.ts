import { describe, expect, test } from "bun:test";
import { barDrop, isNarrowRow } from "@/chat/commands/hover-bar-fit";

describe("isNarrowRow", () => {
  test("collapses the bar only under 360px of row", () => {
    expect(isNarrowRow(359)).toBe(true);
    expect(isNarrowRow(360)).toBe(false);
  });
});

describe("barDrop", () => {
  test("keeps a bar that clears the scroller where it is", () => {
    expect(barDrop(120, 100)).toBe(0);
    expect(barDrop(104, 100)).toBe(0);
  });

  test("drops a clipped bar to 4px below the scroller's top", () => {
    expect(barDrop(86, 100)).toBe(18);
  });
});
