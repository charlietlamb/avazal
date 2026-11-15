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

const atColumn = (index: number): PaneDrop => ({ kind: "column", index });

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
): PaneDrop | null => {
  const { columns } = geometry;
  if (!inGrid(geometry, x, y)) {
    return null;
  }
  const index = columns.findIndex(({ box }) => x <= box.right);
  const column = columns[index];
  if (column === undefined) {
    return canColumn ? atColumn(columns.length) : null;
  }
  if (x < column.box.left) {
    return canColumn ? atColumn(index) : null;
  }
  const row = column.panes.findIndex(({ box }) => y <= box.bottom);
  const at = row === -1 ? column.panes.length - 1 : row;
  const pane = column.panes[at];
  if (pane === undefined) {
    return canColumn ? atColumn(index + 1) : null;
  }
  const ry = (y - pane.box.top) / (pane.box.bottom - pane.box.top);
  if (canStack && (y < pane.box.top || ry < STACK_EDGE)) {
    return { kind: "stack", column: column.id, index: at };
  }
  if (canStack && ry > 1 - STACK_EDGE) {
    return { kind: "stack", column: column.id, index: at + 1 };
  }
  if (!canColumn) {
    return null;
  }
  const middle = (column.box.left + column.box.right) / 2;
  return atColumn(x < middle ? index : index + 1);
};
