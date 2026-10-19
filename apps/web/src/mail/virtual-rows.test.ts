import { describe, expect, test } from "bun:test";
import { initialRows, scrollToReveal, visibleRows } from "@/mail/virtual-rows";

describe("visibleRows", () => {
  test("renders the rows on screen plus eight either side", () => {
    expect(
      visibleRows({ count: 100, offset: 6, scrollTop: 760, height: 760 })
    ).toEqual({ start: 1, end: 28 });
  });

  test("clamps the window to the list", () => {
    expect(
      visibleRows({ count: 12, offset: 6, scrollTop: 0, height: 900 })
    ).toEqual({ start: 0, end: 12 });
  });

  test("starts with the first screenful before anything is measured", () => {
    expect(initialRows(100)).toEqual({ start: 0, end: 24 });
    expect(initialRows(3)).toEqual({ start: 0, end: 3 });
  });
});

describe("scrollToReveal", () => {
  const viewport = { offset: 6, scrollTop: 760, height: 380 };

  test("scrolls up to a row above the viewport", () => {
    expect(scrollToReveal(2, viewport)).toBe(158);
  });

  test("scrolls down just enough for a row below the viewport", () => {
    expect(scrollToReveal(20, viewport)).toBe(1222);
  });

  test("leaves the scroll alone for a row already in view", () => {
    expect(scrollToReveal(11, viewport)).toBe(760);
  });
});
