import type { SpecBox } from "../design/artboards";
import type { SheetElement } from "./capture-sheet";

export interface Mismatch {
  readonly actual: string;
  readonly expected: string;
  readonly key: string;
  readonly property: string;
}

/* Geometry from docs/design/todo-sheet-v2/source/r6.ts.txt with the grid table rows from todo-sheet-v2-spec.md, in frame coordinates under the 34px tab strip. */
const PAGE_X = 24;
const TOOLBAR = { y: 6, height: 44 };
const TABLE_Y = 50;
const CHIP_ROW_HEIGHT = 40;
const HEADER_HEIGHT = 32;
const ROW_HEIGHT = 36;
const VIEW_TAB_HEIGHT = 26;
const CARD_RADIUS = "10px";
const TOLERANCE = 1;

const near = (expected: number, actual: number) =>
  Math.abs(expected - actual) <= TOLERANCE;

const fmt = (box: Partial<SpecBox>) =>
  `${box.x ?? "·"},${box.y ?? "·"} ${box.width ?? "·"}×${box.height ?? "·"}`;

const boxCheck = (
  key: string,
  expected: Partial<SpecBox>,
  actual: SpecBox | undefined
): Mismatch[] => {
  const fits =
    actual !== undefined &&
    (Object.keys(expected) as (keyof SpecBox)[]).every((side) =>
      near(expected[side] ?? 0, actual[side])
    );
  return fits
    ? []
    : [
        {
          key,
          property: "box",
          expected: fmt(expected),
          actual: actual === undefined ? "missing" : fmt(actual),
        },
      ];
};

const all = (elements: readonly SheetElement[], key: string) =>
  elements.filter((element) => element.key === key);

const first = (elements: readonly SheetElement[], key: string) =>
  all(elements, key)[0];

export interface LayoutReport {
  readonly checks: number;
  readonly mismatches: readonly Mismatch[];
}

export const checkLayout = (
  elements: readonly SheetElement[],
  mainWidth: number,
  {
    rows: rowsChecked,
    toolbar,
  }: { readonly rows: boolean; readonly toolbar: boolean }
): LayoutReport => {
  const width = mainWidth - 2 * PAGE_X;
  const card = first(elements, "todo-scroll");
  const chips = first(elements, "todo-chips");
  const tableY = TABLE_Y + (chips === undefined ? 0 : CHIP_ROW_HEIGHT);
  const checks: Mismatch[][] = [
    toolbar
      ? boxCheck(
          "todo-toolbar",
          { x: PAGE_X, y: TOOLBAR.y, width, height: TOOLBAR.height },
          first(elements, "todo-toolbar")?.box
        )
      : [],
    boxCheck(
      "todo-scroll",
      { x: PAGE_X, y: toolbar ? tableY : PAGE_X, width },
      card?.box
    ),
    ...all(elements, "todo-view").map((tab, index) =>
      boxCheck(
        `todo-view#${index}`,
        {
          y: TOOLBAR.y + (TOOLBAR.height - VIEW_TAB_HEIGHT) / 2,
          height: VIEW_TAB_HEIGHT,
        },
        tab.box
      )
    ),
  ];
  const header = first(elements, "todo-columns");
  if (header !== undefined) {
    checks.push(
      boxCheck(
        "todo-columns",
        { x: PAGE_X, y: tableY, width, height: HEADER_HEIGHT },
        header.box
      )
    );
  }
  if (rowsChecked) {
    checks.push(
      ...all(elements, "todo-row").map((row, index) =>
        boxCheck(
          `todo-row#${index}`,
          {
            x: PAGE_X,
            y: tableY + HEADER_HEIGHT + ROW_HEIGHT * index,
            width,
            height: ROW_HEIGHT,
          },
          row.box
        )
      )
    );
  }
  const radius = card?.styles["border-top-left-radius"];
  if (card !== undefined && radius !== CARD_RADIUS) {
    checks.push([
      {
        key: "todo-scroll",
        property: "border-radius",
        expected: CARD_RADIUS,
        actual: radius ?? "",
      },
    ]);
  }
  return {
    checks: checks.length,
    mismatches: checks.flat(),
  };
};
