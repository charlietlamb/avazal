import { describe, expect, test } from "bun:test";
import { dropAt, type GridGeometry } from "@/panes/pane-drop";

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

/* Main 0–460, column a 466–796 split in two, column b 802–1132. */
const geometry: GridGeometry = {
  grid: box(0, 0, 1132, 840),
  columns: [
    {
      id: "main-column",
      box: box(0, 0, 460, 840),
      panes: [{ id: "main", box: box(0, 0, 460, 840) }],
    },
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
  test("the main card's halves open a column either side of it", () => {
    const right = dropAt(geometry, 300, 400);
    expect(right?.drop).toEqual({ kind: "column", index: 1 });
    expect(right?.zone).toEqual({ x: 230, y: 0, width: 401, height: 840 });
    const left = dropAt(geometry, 100, 400);
    expect(left?.drop).toEqual({ kind: "column", index: 0 });
    expect(left?.zone).toMatchObject({ x: 0, width: 230 });
  });

  test("the main card's top and bottom quarters stack a pane on it", () => {
    expect(dropAt(geometry, 200, 20)?.drop).toEqual({
      kind: "stack",
      column: "main-column",
      index: 0,
    });
    expect(dropAt(geometry, 200, 820)?.drop).toEqual({
      kind: "stack",
      column: "main-column",
      index: 1,
    });
  });

  test("the halves of a pane open a column either side of it", () => {
    expect(dropAt(geometry, 1100, 400)?.drop).toEqual({
      kind: "column",
      index: 3,
    });
    expect(dropAt(geometry, 820, 400)?.drop).toEqual({
      kind: "column",
      index: 2,
    });
  });

  test("just past the outer cards opens an edge column over the outer half", () => {
    const right = dropAt(geometry, 1150, 400);
    expect(right?.drop).toEqual({ kind: "column", index: 3 });
    expect(right?.zone).toMatchObject({ x: 967, width: 165 });
    expect(dropAt(geometry, -10, 400)?.drop).toEqual({
      kind: "column",
      index: 0,
    });
  });

  test("a gap between columns inserts there", () => {
    expect(dropAt(geometry, 799, 400)?.drop).toEqual({
      kind: "column",
      index: 2,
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
    expect(between?.zone).toEqual({
      x: 466,
      y: 208.5,
      width: 330,
      height: 423,
    });
  });

  test("without stacking, edges fall back to columns", () => {
    expect(dropAt(geometry, 900, 20, { canStack: false })?.drop).toEqual({
      kind: "column",
      index: 2,
    });
  });

  test("with no width for a column, only splits count", () => {
    const tight = { canColumn: false };
    expect(dropAt(geometry, 900, 400, tight)).toBeNull();
    expect(dropAt(geometry, 1150, 400, tight)).toBeNull();
    expect(dropAt(geometry, 200, 20, tight)?.drop).toEqual({
      kind: "stack",
      column: "main-column",
      index: 0,
    });
  });

  test("outside the grid there is no target", () => {
    expect(dropAt(geometry, -40, 400)).toBeNull();
    expect(dropAt(geometry, 400, 900)).toBeNull();
    expect(dropAt(geometry, 1200, 400)).toBeNull();
  });
});
