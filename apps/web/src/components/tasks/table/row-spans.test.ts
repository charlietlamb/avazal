import { describe, expect, it } from "bun:test";
import { rowSpans } from "@/components/tasks/table/row-spans";

const ROWS = Array.from({ length: 2000 }, (_, index) => `row-${index}`);
const ROW_PX = 36;
const same = (row: string) => row;
const rowHeight = () => ROW_PX;

describe("row spans", () => {
  it("SP-20: a 2,000-row list mounts only its window, with one gap each side", () => {
    const shown = new Set(ROWS.slice(1000, 1040));
    expect(rowSpans(ROWS, same, (key) => shown.has(key), rowHeight)).toEqual([
      { _tag: "Gap", height: 1000 * ROW_PX, key: "gap:row-0" },
      { _tag: "Rows", rows: ROWS.slice(1000, 1040) },
      { _tag: "Gap", height: 960 * ROW_PX, key: "gap:row-1040" },
    ]);
  });

  it("keeps a pinned row far from the window mounted in its place", () => {
    const shown = new Set(["row-0", "row-1", "row-1500"]);
    expect(rowSpans(ROWS, same, (key) => shown.has(key), rowHeight)).toEqual([
      { _tag: "Rows", rows: ["row-0", "row-1"] },
      { _tag: "Gap", height: 1498 * ROW_PX, key: "gap:row-2" },
      { _tag: "Rows", rows: ["row-1500"] },
      { _tag: "Gap", height: 499 * ROW_PX, key: "gap:row-1501" },
    ]);
  });

  it("gives a gap the measured height of the rows it stands for", () => {
    const sizes = new Map([["row-1", 72]]);
    expect(
      rowSpans(
        ROWS.slice(0, 3),
        same,
        (key) => key === "row-0",
        (key) => sizes.get(key) ?? ROW_PX
      ).at(-1)
    ).toEqual({ _tag: "Gap", height: 108, key: "gap:row-1" });
  });
});
