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

export interface DropZone {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export interface GridHit {
  readonly drop: PaneDrop;
  readonly zone: DropZone;
}

/* A pane or link dragged onto the tab strip opens as a tab of its own. */
export type DropHit =
  | GridHit
  | { readonly drop: { readonly kind: "tab" }; readonly zone: DropZone };

/* The top and bottom quarter of a card splits its column instead. */
const STACK_EDGE = 0.25;
/* Dropping just past the outer cards still lands in a new edge column. */
const EDGE_SLACK = 32;

interface Span {
  readonly end: number;
  readonly start: number;
}

const halfway = ({ start, end }: Span) => (start + end) / 2;

const landing = (
  before: Span | undefined,
  after: Span | undefined,
  whole: Span
): Span => ({
  start: before === undefined ? (after?.start ?? whole.start) : halfway(before),
  end: after === undefined ? (before?.end ?? whole.end) : halfway(after),
});

const across = (box: Box | undefined): Span | undefined =>
  box && { start: box.left, end: box.right };

const down = (box: Box | undefined): Span | undefined =>
  box && { start: box.top, end: box.bottom };

const columnZone = (geometry: GridGeometry, index: number): DropZone => {
  const { columns, grid } = geometry;
  const { start, end } = landing(
    across(columns[index - 1]?.box),
    across(columns[index]?.box),
    { start: grid.left, end: grid.right }
  );
  return {
    x: start,
    y: grid.top,
    width: end - start,
    height: grid.bottom - grid.top,
  };
};

const stackZone = (
  column: GridGeometry["columns"][number],
  row: number
): DropZone => {
  const { start, end } = landing(
    down(column.panes[row - 1]?.box),
    down(column.panes[row]?.box),
    { start: column.box.top, end: column.box.bottom }
  );
  return {
    x: column.box.left,
    y: start,
    width: column.box.right - column.box.left,
    height: end - start,
  };
};

const atColumn = (geometry: GridGeometry, index: number): GridHit => ({
  drop: { kind: "column", index },
  zone: columnZone(geometry, index),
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
      zone: stackZone(column, at),
    };
  }
  if (canStack && ry > 1 - STACK_EDGE) {
    return {
      drop: { kind: "stack", column: column.id, index: at + 1 },
      zone: stackZone(column, at + 1),
    };
  }
  if (!canColumn) {
    return null;
  }
  const middle = (column.box.left + column.box.right) / 2;
  return atColumn(geometry, x < middle ? index : index + 1);
};
