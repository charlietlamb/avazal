import { describe, expect, test } from "bun:test";
import { dropAt, edgeAt, type GridGeometry } from "@/panes/pane-drop";

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

/* Main 0–460, column a 466–796 split in two, column b 802–1132. */
const geometry: GridGeometry = {
  grid: box(0, 0, 1132, 840),
  main: box(0, 0, 460, 840),
  columns: [
    {
      id: "a",
      box: box(466, 0, 796, 840),
      panes: [
        { id: "a1", box: box(466, 0, 796, 417) },
        { id: "a2", box: box(466, 423, 796, 840) },
      ],
    },
    {
      id: "b",
      box: box(802, 0, 1132, 840),
      panes: [{ id: "b1", box: box(802, 0, 1132, 840) }],
    },
  ],
};

describe("pane drop targets", () => {
  test("anywhere on the main surface opens a column right of it", () => {
    const hit = dropAt(geometry, 200, 400);
    expect(hit?.drop).toEqual({ kind: "column", index: 0 });
    expect(hit?.line.x).toBe(461);
    expect(hit?.line.height).toBe(840);
  });

  test("the right half of a pane opens a column right of it", () => {
    expect(dropAt(geometry, 1100, 400)?.drop).toEqual({
      kind: "column",
      index: 2,
    });
  });

  test("the left half of a pane opens a column left of it", () => {
    expect(dropAt(geometry, 820, 400)?.drop).toEqual({
      kind: "column",
      index: 1,
    });
  });

  test("just past the last card still opens a right column", () => {
    const hit = dropAt(geometry, 1150, 400);
    expect(hit?.drop).toEqual({ kind: "column", index: 2 });
    expect(hit?.line.x).toBe(1133);
  });

  test("a gap between columns inserts there", () => {
    expect(dropAt(geometry, 799, 400)?.drop).toEqual({
      kind: "column",
      index: 1,
    });
  });

  test("the top and bottom quarters of a pane split its column", () => {
    expect(dropAt(geometry, 900, 20)?.drop).toEqual({
      kind: "stack",
      column: "b",
      index: 0,
    });
    expect(dropAt(geometry, 600, 400)?.drop).toEqual({
      kind: "stack",
      column: "a",
      index: 1,
    });
    const between = dropAt(geometry, 600, 420);
    expect(between?.drop).toEqual({ kind: "stack", column: "a", index: 1 });
    expect(between?.line.y).toBe(418);
  });

  test("without stacking, edges fall back to columns", () => {
    expect(dropAt(geometry, 900, 20, false)?.drop).toEqual({
      kind: "column",
      index: 1,
    });
  });

  test("a new pane lands at the right edge from anywhere in the grid", () => {
    for (const [x, y] of [
      [200, 400],
      [600, 20],
      [1100, 800],
    ] as const) {
      const hit = edgeAt(geometry, x, y);
      expect(hit?.drop).toEqual({ kind: "column", index: 2 });
      expect(hit?.line.x).toBe(1133);
    }
    expect(edgeAt(geometry, 400, 900)).toBeNull();
  });

  test("outside the grid there is no target", () => {
    expect(dropAt(geometry, -10, 400)).toBeNull();
    expect(dropAt(geometry, 400, 900)).toBeNull();
    expect(dropAt(geometry, 1300, 400)).toBeNull();
  });
});
