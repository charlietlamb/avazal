import { describe, expect, test } from "bun:test";
import { shownRange, tabCapacity } from "@/tabs/bar/tab-layout";

describe("tabCapacity", () => {
  test("fits every tab when there is room", () => {
    expect(tabCapacity(1000, 3)).toBe(3);
  });

  test("leaves room for the menu once tabs overflow", () => {
    expect(tabCapacity(500, 10)).toBe(3);
    expect(tabCapacity(500 + 34, 10)).toBe(4);
  });

  test("keeps one tab when there is no room for a full one", () => {
    expect(tabCapacity(20, 4)).toBe(1);
    expect(tabCapacity(20, 0)).toBe(0);
  });
});

describe("shownRange", () => {
  test("keeps the current window while the active tab is inside it", () => {
    expect(shownRange(10, 4, 3, 2)).toEqual({ start: 2, end: 6 });
    expect(shownRange(10, 4, 5, 2)).toEqual({ start: 2, end: 6 });
  });

  test("moves the window only as far as needed to show the active tab", () => {
    expect(shownRange(10, 4, 1, 3)).toEqual({ start: 1, end: 5 });
    expect(shownRange(10, 4, 8, 2)).toEqual({ start: 5, end: 9 });
  });

  test("clamps a stale window to the tabs that exist", () => {
    expect(shownRange(6, 4, -1, 5)).toEqual({ start: 2, end: 6 });
  });

  test("shows everything that fits", () => {
    expect(shownRange(3, 5, 2)).toEqual({ start: 0, end: 3 });
  });

  test("keeps the leading tabs while the active one is among them", () => {
    expect(shownRange(10, 4, 2)).toEqual({ start: 0, end: 4 });
  });

  test("slides so the active tab is the last one shown", () => {
    expect(shownRange(10, 4, 7)).toEqual({ start: 4, end: 8 });
  });

  test("shows the leading tabs when nothing is active", () => {
    expect(shownRange(10, 4, -1)).toEqual({ start: 0, end: 4 });
  });

  test("shows nothing without room", () => {
    expect(shownRange(10, 0, 3)).toEqual({ start: 0, end: 0 });
  });
});
