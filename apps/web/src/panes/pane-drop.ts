import type { PaneDrop } from "@/panes/pane-layout";

export interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface GridGeometry {
  readonly columns: readonly {
    readonly id: string;
    readonly box: Box;
    readonly panes: readonly { readonly id: string; readonly box: Box }[];
  }[];
  readonly grid: Box;
  readonly main: Box;
}

export interface DropLine {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export interface DropHit {
  readonly drop: PaneDrop;
  readonly line: DropLine;
}

/* Paper MP2·B: a 4px line centred in the 6px gap where the pane will land. */
const LINE = 4;
/* The top and bottom quarter of a pane splits its column instead. */
const STACK_EDGE = 0.25;
/* Dropping just past the last card still lands in a new right column. */
const RIGHT_SLACK = 32;

const columnLine = (geometry: GridGeometry, index: number): DropLine => {
  const { columns, grid, main } = geometry;
  const before = index === 0 ? main : columns[index - 1]?.box;
  const after = columns[index]?.box;
  const left = before?.right ?? main.right;
  const x = after === undefined ? left + 3 : (left + after.left) / 2;
  return {
    x: x - LINE / 2,
    y: grid.top,
    width: LINE,
    height: grid.bottom - grid.top,
  };
};

const stackLine = (
  column: GridGeometry["columns"][number],
  row: number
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
    x: column.box.left,
    y,
    width: column.box.right - column.box.left,
    height: LINE,
  };
};

const atColumn = (geometry: GridGeometry, index: number): DropHit => ({
  drop: { kind: "column", index },
  line: columnLine(geometry, index),
});

const inGrid = ({ grid, main }: GridGeometry, x: number, y: number) =>
  y >= grid.top &&
  y <= grid.bottom &&
  x >= main.left &&
  x <= grid.right + RIGHT_SLACK;

/* New panes always land in a new column at the right edge, wherever they drop. */
export const edgeAt = (
  geometry: GridGeometry,
  x: number,
  y: number
): DropHit | null =>
  inGrid(geometry, x, y) ? atColumn(geometry, geometry.columns.length) : null;

/* Where a moved pane released at (x, y) lands, or null when it is outside the grid. */
export const dropAt = (
  geometry: GridGeometry,
  x: number,
  y: number,
  canStack = true
): DropHit | null => {
  const { columns, main } = geometry;
  if (!inGrid(geometry, x, y)) {
    return null;
  }
  if (x <= main.right) {
    return atColumn(geometry, 0);
  }
  const index = columns.findIndex(({ box }) => x <= box.right);
  const column = columns[index];
  if (column === undefined) {
    return atColumn(geometry, columns.length);
  }
  if (x < column.box.left) {
    return atColumn(geometry, index);
  }
  const row = column.panes.findIndex(({ box }) => y <= box.bottom);
  const pane = column.panes[row === -1 ? column.panes.length - 1 : row];
  if (pane === undefined) {
    return atColumn(geometry, index + 1);
  }
  const at = row === -1 ? column.panes.length - 1 : row;
  const height = pane.box.bottom - pane.box.top;
  const ry = (y - pane.box.top) / height;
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
  const middle = (column.box.left + column.box.right) / 2;
  return atColumn(geometry, x < middle ? index : index + 1);
};
