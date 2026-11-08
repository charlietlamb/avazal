import { describe, expect, test } from "bun:test";
import {
  initialRows,
  rowOffsets,
  scrollToReveal,
  visibleRows,
} from "@/mail/list/virtual-rows";

const even = rowOffsets(Array.from({ length: 100 }, () => 36));

describe("visibleRows", () => {
  test("renders the rows on screen plus eight either side", () => {
    expect(
      visibleRows(even, { offset: 6, scrollTop: 360, height: 360 })
    ).toEqual({ start: 1, end: 28 });
  });

  test("clamps the window to the list", () => {
    expect(
      visibleRows(rowOffsets([28, 36, 36, 40, 36]), {
        offset: 0,
        scrollTop: 0,
        height: 900,
      })
    ).toEqual({ start: 0, end: 5 });
  });

  test("starts with the first screenful before anything is measured", () => {
    expect(initialRows(100)).toEqual({ start: 0, end: 24 });
    expect(initialRows(3)).toEqual({ start: 0, end: 3 });
  });
});

describe("scrollToReveal", () => {
  const offsets = rowOffsets([28, 36, 36, 40, 36, 36, 36, 36, 36, 36, 36]);
  const viewport = { offset: 6, scrollTop: 200, height: 100 };

  test("scrolls up to a row above the viewport", () => {
    expect(scrollToReveal(offsets, 1, viewport)).toBe(34);
  });

  test("scrolls down just enough for a row below the viewport", () => {
    expect(scrollToReveal(offsets, 8, viewport)).toBe(226);
  });

  test("leaves the scroll alone for a row already in view", () => {
    expect(scrollToReveal(offsets, 6, viewport)).toBe(200);
  });
});
