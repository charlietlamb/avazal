import type { PaneDrop } from "@/panes/pane-layout";

export interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/* Every column in the grid, the main card's included, left to right. */
export interface GridGeometry {
  readonly columns: readonly {
    readonly id: string;
    readonly box: Box;
    readonly panes: readonly { readonly id: string; readonly box: Box }[];
  }[];
  readonly grid: Box;
}

export interface DropLine {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export interface GridHit {
  readonly drop: PaneDrop;
  readonly line: DropLine;
}

/* A pane or link dragged onto the tab strip opens as a tab of its own. */
export type DropHit =
  | GridHit
  | { readonly drop: { readonly kind: "tab" }; readonly line: DropLine };

/* Paper v3a2 · 13 · E: a 3px pill on the gap where the pane will land, 40% of its length, centred on the pointer. */
const LINE = 3;
const PILL = 0.4;
/* The top and bottom quarter of a card splits its column instead. */
const STACK_EDGE = 0.25;
/* Dropping just past the outer cards still lands in a new edge column. */
const EDGE_SLACK = 32;
/* Half the gap between cards, where the line sits outside the outer cards. */
const HALF_GAP = 1;

/* Where a pill of 40% of [from, to] starts when centred on `at`, kept inside the span. */
const pillStart = (from: number, to: number, at: number) => {
  const length = (to - from) * PILL;
  return Math.min(Math.max(at - length / 2, from), to - length);
};

const columnLine = (
  geometry: GridGeometry,
  index: number,
  pointerY: number
): DropLine => {
  const { columns, grid } = geometry;
  const before = columns[index - 1]?.box;
  const after = columns[index]?.box;
  let x = grid.left;
  if (before !== undefined && after !== undefined) {
    x = (before.right + after.left) / 2;
  } else if (before !== undefined) {
    x = before.right + HALF_GAP;
  } else if (after !== undefined) {
    x = after.left - HALF_GAP;
  }
  return {
    x: x - LINE / 2,
    y: pillStart(grid.top, grid.bottom, pointerY),
    width: LINE,
    height: (grid.bottom - grid.top) * PILL,
  };
};

const stackLine = (
  column: GridGeometry["columns"][number],
  row: number,
  pointerX: number
): DropLine => {
  const above = column.panes[row - 1]?.box;
  const below = column.panes[row]?.box;
  let y = column.box.top;
  if (above !== undefined && below !== undefined) {
    y = (above.bottom + below.top) / 2 - LINE / 2;
  } else if (above !== undefined) {
    y = above.bottom - LINE;
  }
  return {
    x: pillStart(column.box.left, column.box.right, pointerX),
    y,
    width: (column.box.right - column.box.left) * PILL,
    height: LINE,
  };
};

const atColumn = (
  geometry: GridGeometry,
  index: number,
  pointerY: number
): GridHit => ({
  drop: { kind: "column", index },
  line: columnLine(geometry, index, pointerY),
});

const inGrid = ({ grid }: GridGeometry, x: number, y: number) =>
  y >= grid.top &&
  y <= grid.bottom &&
  x >= grid.left - EDGE_SLACK &&
  x <= grid.right + EDGE_SLACK;

/* Where a pane released at (x, y) lands, or null when it is outside the grid.
   Without `canColumn` only splits of an existing column count (no width for
   another column); without `canStack` only new columns do. */
export const dropAt = (
  geometry: GridGeometry,
  x: number,
  y: number,
  { canColumn = true, canStack = true } = {}
): GridHit | null => {
  const { columns } = geometry;
  if (!inGrid(geometry, x, y)) {
    return null;
  }
  const index = columns.findIndex(({ box }) => x <= box.right);
  const column = columns[index];
  if (column === undefined) {
    return canColumn ? atColumn(geometry, columns.length, y) : null;
  }
  if (x < column.box.left) {
    return canColumn ? atColumn(geometry, index, y) : null;
  }
  const row = column.panes.findIndex(({ box }) => y <= box.bottom);
  const at = row === -1 ? column.panes.length - 1 : row;
  const pane = column.panes[at];
  if (pane === undefined) {
    return canColumn ? atColumn(geometry, index + 1, y) : null;
  }
  const ry = (y - pane.box.top) / (pane.box.bottom - pane.box.top);
  if (canStack && (y < pane.box.top || ry < STACK_EDGE)) {
    return {
      drop: { kind: "stack", column: column.id, index: at },
      line: stackLine(column, at, x),
    };
  }
  if (canStack && ry > 1 - STACK_EDGE) {
    return {
      drop: { kind: "stack", column: column.id, index: at + 1 },
      line: stackLine(column, at + 1, x),
    };
  }
  if (!canColumn) {
    return null;
  }
  const middle = (column.box.left + column.box.right) / 2;
  return atColumn(geometry, x < middle ? index : index + 1, y);
};
