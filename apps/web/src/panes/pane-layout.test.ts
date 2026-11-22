import { describe, expect, test } from "bun:test";
import {
  appendDrop,
  EMPTY_LAYOUT,
  fitsSideBySide,
  insertPane,
  isFull,
  MAIN_COLUMN,
  MAIN_PANE,
  moveBeside,
  movePane,
  openDrop,
  type Pane,
  type PaneLayout,
  pinPane,
  removePane,
  roomFor,
  sameShape,
  setPaneHref,
  splitDrop,
  stepFocus,
  withMain,
} from "@/panes/pane-layout";

const pane = (id: string): Pane => ({ id, href: `/chat?c=${id}` });

const shape = (layout: PaneLayout) =>
  withMain(layout).columns.map((column) => column.panes.map(({ id }) => id));

const build = (...columns: string[][]): PaneLayout => ({
  columns: columns.map((ids, index) => ({
    id: `col${index}`,
    panes: ids.map(pane),
  })),
});

describe("pane layout", () => {
  test("new panes always open as a new column on the right", () => {
    let layout = EMPTY_LAYOUT;
    for (const id of ["a", "b", "c"]) {
      layout = insertPane(layout, pane(id), appendDrop(layout));
    }
    expect(shape(layout)).toEqual([["main"], ["a"], ["b"], ["c"]]);
    expect(isFull(layout)).toBe(true);
  });

  test("another column needs room at every surface's minimum width", () => {
    const two = build(["a"], ["b"]);
    /* 360 main + 3 × (280 + 8) */
    expect(roomFor(two, 1224, false)).toBe("open");
    expect(roomFor(two, 1223, false)).toBe("tight");
    expect(roomFor(two, 1223, true)).toBe("open");
    expect(roomFor(two, null, false)).toBe("open");
    expect(roomFor(build(["a"], ["b"], ["c"]), 4000, false)).toBe("full");
    expect(fitsSideBySide(2, 936)).toBe(true);
    expect(fitsSideBySide(2, 935)).toBe(false);
  });

  test("a column drop inserts between columns, main's included", () => {
    const layout = build(["a"], ["b"]);
    expect(
      shape(insertPane(layout, pane("c"), { kind: "column", index: 2 }))
    ).toEqual([["main"], ["a"], ["c"], ["b"]]);
    expect(
      shape(insertPane(layout, pane("c"), { kind: "column", index: 0 }))
    ).toEqual([["c"], ["main"], ["a"], ["b"]]);
  });

  test("a stack drop splits a column, main's included", () => {
    const layout = build(["a"], ["b"]);
    expect(
      shape(
        insertPane(layout, pane("c"), {
          kind: "stack",
          column: "col1",
          index: 0,
        })
      )
    ).toEqual([["main"], ["a"], ["c", "b"]]);
    expect(
      shape(
        insertPane(layout, pane("c"), {
          kind: "stack",
          column: MAIN_COLUMN,
          index: 1,
        })
      )
    ).toEqual([["main", "c"], ["a"], ["b"]]);
  });

  test("removing the last pane of a column drops the column", () => {
    expect(shape(removePane(build(["a"], ["b", "c"]), "a"))).toEqual([
      ["main"],
      ["b", "c"],
    ]);
  });

  test("split right and down land beside and under the card", () => {
    const layout = build(["a", "b"], ["c"]);
    const right = splitDrop(layout, "a", "right");
    const down = splitDrop(layout, "a", "down");
    expect(
      shape(insertPane(layout, pane("x"), right ?? appendDrop(layout)))
    ).toEqual([[MAIN_PANE], ["a", "b"], ["x"], ["c"]]);
    expect(
      shape(insertPane(layout, pane("x"), down ?? appendDrop(layout)))
    ).toEqual([[MAIN_PANE], ["a", "x", "b"], ["c"]]);
    const main = splitDrop(EMPTY_LAYOUT, MAIN_PANE, "down");
    expect(
      shape(
        insertPane(EMPTY_LAYOUT, pane("x"), main ?? appendDrop(EMPTY_LAYOUT))
      )
    ).toEqual([[MAIN_PANE, "x"]]);
    expect(splitDrop(layout, "missing", "right")).toBeNull();
  });

  test("a pane opens beside the card it came from, else at the right edge", () => {
    const layout = build(["a"], ["b"]);
    expect(shape(insertPane(layout, pane("x"), openDrop(layout, "a")))).toEqual(
      [[MAIN_PANE], ["a"], ["x"], ["b"]]
    );
    expect(
      shape(insertPane(layout, pane("x"), openDrop(layout, MAIN_PANE)))
    ).toEqual([[MAIN_PANE], ["x"], ["a"], ["b"]]);
    expect(
      shape(insertPane(layout, pane("x"), openDrop(layout, null)))
    ).toEqual([[MAIN_PANE], ["a"], ["b"], ["x"]]);
  });

  test("a reused pane follows the card it came from unless pinned", () => {
    const layout = build(["a"], ["b"], ["t"]);
    expect(shape(moveBeside(layout, "t", "a"))).toEqual([
      [MAIN_PANE],
      ["a"],
      ["t"],
      ["b"],
    ]);
    expect(moveBeside(layout, "t", "b")).toBe(layout);
    expect(moveBeside(layout, "t", null)).toBe(layout);
    const pinned = pinPane(layout, "t");
    expect(moveBeside(pinned, "t", "a")).toBe(pinned);
  });

  test("the pane left after a close fills its column", () => {
    const resized: PaneLayout = {
      columns: [
        {
          id: "col0",
          panes: [
            { ...pane("a"), size: 0.6 },
            { ...pane("b"), size: 1.4 },
          ],
        },
      ],
    };
    const left = removePane(resized, "b");
    expect(withMain(left).columns[1]?.panes[0]?.size).toBe(1);
  });

  test("removing the last pane leaves no split, and main never goes", () => {
    const above = insertPane(build(), pane("a"), {
      kind: "stack",
      column: MAIN_COLUMN,
      index: 0,
    });
    expect(removePane(above, "a")).toBe(EMPTY_LAYOUT);
    expect(removePane(above, MAIN_PANE)).toBe(above);
  });

  test("moving a lone pane right accounts for its own column", () => {
    const layout = build(["a"], ["b"], ["c"]);
    expect(shape(movePane(layout, "a", { kind: "column", index: 4 }))).toEqual([
      ["main"],
      ["b"],
      ["c"],
      ["a"],
    ]);
    expect(
      sameShape(layout, movePane(layout, "a", { kind: "column", index: 2 }))
    ).toBe(true);
  });

  test("a pane moves left of, above or below the main card", () => {
    const layout = build(["a"], ["b"]);
    expect(shape(movePane(layout, "b", { kind: "column", index: 0 }))).toEqual([
      ["b"],
      ["main"],
      ["a"],
    ]);
    const above = movePane(layout, "a", {
      kind: "stack",
      column: MAIN_COLUMN,
      index: 0,
    });
    expect(shape(above)).toEqual([["a", "main"], ["b"]]);
    expect(
      shape(
        movePane(above, "a", { kind: "stack", column: MAIN_COLUMN, index: 2 })
      )
    ).toEqual([["main", "a"], ["b"]]);
  });

  test("the main card moves like any pane", () => {
    const layout = build(["a"], ["b"]);
    expect(
      shape(movePane(layout, MAIN_PANE, { kind: "column", index: 3 }))
    ).toEqual([["a"], ["b"], ["main"]]);
    expect(
      shape(
        movePane(layout, MAIN_PANE, { kind: "stack", column: "col1", index: 1 })
      )
    ).toEqual([["a"], ["b", "main"]]);
  });

  test("moving within a column reorders it", () => {
    const layout = build(["a", "b", "c"]);
    expect(
      shape(movePane(layout, "a", { kind: "stack", column: "col0", index: 3 }))
    ).toEqual([["main"], ["b", "c", "a"]]);
  });

  test("moving a stacked pane out makes its own column", () => {
    expect(
      shape(movePane(build(["a", "b"]), "b", { kind: "column", index: 2 }))
    ).toEqual([["main"], ["a"], ["b"]]);
  });

  test("a lone pane dropped onto its own column stays put", () => {
    const layout = build(["a"], ["b"]);
    expect(
      movePane(layout, "a", { kind: "stack", column: "col0", index: 1 })
    ).toBe(layout);
  });

  test("href updates keep the same layout when unchanged", () => {
    const layout = build(["a"]);
    expect(setPaneHref(layout, "a", "/chat?c=a")).toBe(layout);
    expect(setPaneHref(layout, "a", "/files").columns[0]?.panes[0]?.href).toBe(
      "/files"
    );
  });

  test("focus steps through main then panes and wraps", () => {
    const layout = build(["a", "b"], ["c"]);
    expect(stepFocus(layout, "main", 1)).toBe("a");
    expect(stepFocus(layout, "b", 1)).toBe("c");
    expect(stepFocus(layout, "c", 1)).toBe("main");
    expect(stepFocus(layout, "main", -1)).toBe("c");
  });
});
