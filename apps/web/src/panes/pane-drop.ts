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

/* Paper v3a2 · 13 · E: a 3px pill centred on the gap where the pane will land, 40% of its length. */
const LINE = 3;
const PILL = 0.4;
/* The top and bottom quarter of a card splits its column instead. */
const STACK_EDGE = 0.25;
/* Dropping just past the outer cards still lands in a new edge column. */
const EDGE_SLACK = 32;
/* Where the new seam will be: the gap between two cards, or the middle of the
   one card that splits to make room. */
const seamAt = (
  before: readonly [number, number] | undefined,
  after: readonly [number, number] | undefined
) => {
  if (before !== undefined && after !== undefined) {
    return (before[1] + after[0]) / 2;
  }
  const [start, end] = before ?? after ?? [0, 0];
  return (start + end) / 2;
};

const pillAlong = (start: number, end: number) => ({
  at: start + ((end - start) * (1 - PILL)) / 2,
  length: (end - start) * PILL,
});

const columnLine = (geometry: GridGeometry, index: number): DropLine => {
  const { columns, grid } = geometry;
  const before = columns[index - 1]?.box;
  const after = columns[index]?.box;
  const x = seamAt(
    before && [before.left, before.right],
    after && [after.left, after.right]
  );
  const { at, length } = pillAlong(grid.top, grid.bottom);
  return { x: x - LINE / 2, y: at, width: LINE, height: length };
};

const stackLine = (
  column: GridGeometry["columns"][number],
  row: number
): DropLine => {
  const above = column.panes[row - 1]?.box;
  const below = column.panes[row]?.box;
  const y = seamAt(
    above && [above.top, above.bottom],
    below && [below.top, below.bottom]
  );
  const { at, length } = pillAlong(column.box.left, column.box.right);
  return { x: at, y: y - LINE / 2, width: length, height: LINE };
};

const atColumn = (geometry: GridGeometry, index: number): GridHit => ({
  drop: { kind: "column", index },
  line: columnLine(geometry, index),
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
    return canColumn ? atColumn(geometry, columns.length) : null;
  }
  if (x < column.box.left) {
    return canColumn ? atColumn(geometry, index) : null;
  }
  const row = column.panes.findIndex(({ box }) => y <= box.bottom);
  const at = row === -1 ? column.panes.length - 1 : row;
  const pane = column.panes[at];
  if (pane === undefined) {
    return canColumn ? atColumn(geometry, index + 1) : null;
  }
  const ry = (y - pane.box.top) / (pane.box.bottom - pane.box.top);
  if (canStack && (y < pane.box.top || ry < STACK_EDGE)) {
    return {
      drop: { kind: "stack", column: column.id, index: at },
      line: stackLine(column, at),
    };
  }
  if (canStack && ry > 1 - STACK_EDGE) {
    return {
      drop: { kind: "stack", column: column.id, index: at + 1 },
      line: stackLine(column, at + 1),
    };
  }
  if (!canColumn) {
    return null;
  }
  const middle = (column.box.left + column.box.right) / 2;
  return atColumn(geometry, x < middle ? index : index + 1);
};
