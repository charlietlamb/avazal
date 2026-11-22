import { describe, expect, test } from "bun:test";
import { fitTabRow, type TabFit, tabRow } from "@avazal/ui/lib/tabs/tab-row";

interface Entry {
  readonly key: string;
}

const entries = (count: number): readonly Entry[] =>
  [
    "messages",
    "files",
    ...Array.from({ length: count - 2 }, (_, index) => `canvas:F${index + 1}`),
  ].map((key) => ({ key }));

const keys = (row: readonly Entry[]) => row.map((entry) => entry.key);

describe("tabRow", () => {
  test("ten tabs or fewer stay inline", () => {
    const row = tabRow(entries(10), "messages");
    expect(row.inline).toHaveLength(10);
    expect(row.overflow).toEqual([]);
  });

  test("tabs past ten go under More in order", () => {
    const row = tabRow(entries(13), "messages");
    expect(keys(row.inline)).toEqual(keys(entries(13).slice(0, 10)));
    expect(keys(row.overflow)).toEqual([
      "canvas:F9",
      "canvas:F10",
      "canvas:F11",
    ]);
  });

  test("an active overflow tab swaps into the last inline slot", () => {
    const row = tabRow(entries(13), "canvas:F10");
    expect(row.inline).toHaveLength(10);
    expect(keys(row.inline).at(-1)).toBe("canvas:F10");
    expect(keys(row.overflow)).toEqual([
      "canvas:F8",
      "canvas:F9",
      "canvas:F11",
    ]);
  });
});

const fit = (
  row: readonly Entry[],
  available: number,
  width = 100
): TabFit => ({
  available,
  gap: 20,
  more: 60,
  widths: new Map(row.map((entry) => [entry.key, width])),
});

describe("fitTabRow", () => {
  test("everything inline when the row fits, without a More slot", () => {
    const row = fitTabRow(entries(4), "messages", fit(entries(4), 460));
    expect(row.inline).toHaveLength(4);
    expect(row.overflow).toEqual([]);
  });

  test("tabs that do not fit go under More, leaving room for the trigger", () => {
    const row = fitTabRow(entries(6), "messages", fit(entries(6), 459));
    expect(keys(row.inline)).toEqual(keys(entries(6).slice(0, 3)));
    expect(row.overflow).toHaveLength(3);
  });

  test("never more than ten inline however wide the row", () => {
    const row = fitTabRow(entries(13), "messages", fit(entries(13), 10_000));
    expect(row.inline).toHaveLength(10);
    expect(row.overflow).toHaveLength(3);
  });

  test("the active tab swaps into the last visible slot", () => {
    const row = fitTabRow(entries(8), "canvas:F6", fit(entries(8), 459));
    expect(keys(row.inline)).toEqual(["messages", "files", "canvas:F6"]);
    expect(keys(row.overflow)).toContain("canvas:F1");
  });

  test("uses each tab's own width", () => {
    const widths = new Map(
      entries(5).map((entry, index) => [entry.key, index === 1 ? 300 : 50])
    );
    const row = fitTabRow(entries(5), "messages", {
      available: 300,
      gap: 10,
      more: 40,
      widths,
    });
    expect(keys(row.inline)).toEqual(["messages"]);
  });

  test("a row too narrow for anything still shows the active tab", () => {
    const row = fitTabRow(entries(5), "canvas:F3", fit(entries(5), 0));
    expect(keys(row.inline)).toEqual(["canvas:F3"]);
    expect(row.overflow).toHaveLength(4);
  });
});
