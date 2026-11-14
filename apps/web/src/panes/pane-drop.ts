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

type Side = "left" | "right" | "top" | "bottom";

/* The landing zone sits this far inside the card it covers. */
const INSET = 4;
/* The top and bottom quarter of a card splits its column instead. */
const STACK_EDGE = 0.25;
/* Dropping just past the outer cards still lands in a new edge column. */
const EDGE_SLACK = 32;

/* The half of a card the new pane will take, on the side it lands. */
const halfOf = ({ left, top, right, bottom }: Box, side: Side): DropZone => {
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;
  const x0 = side === "right" ? midX + INSET / 2 : left + INSET;
  const x1 = side === "left" ? midX - INSET / 2 : right - INSET;
  const y0 = side === "bottom" ? midY + INSET / 2 : top + INSET;
  const y1 = side === "top" ? midY - INSET / 2 : bottom - INSET;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
};

const atColumn = (index: number, beside: Box, side: Side): GridHit => ({
  drop: { kind: "column", index },
  zone: halfOf(beside, side),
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
    const last = columns.at(-1);
    return canColumn && last !== undefined
      ? atColumn(columns.length, last.box, "right")
      : null;
  }
  if (x < column.box.left) {
    return canColumn ? atColumn(index, column.box, "left") : null;
  }
  const row = column.panes.findIndex(({ box }) => y <= box.bottom);
  const at = row === -1 ? column.panes.length - 1 : row;
  const pane = column.panes[at];
  if (pane === undefined) {
    return canColumn ? atColumn(index + 1, column.box, "right") : null;
  }
  const ry = (y - pane.box.top) / (pane.box.bottom - pane.box.top);
  if (canStack && (y < pane.box.top || ry < STACK_EDGE)) {
    return {
      drop: { kind: "stack", column: column.id, index: at },
      zone: halfOf(pane.box, "top"),
    };
  }
  if (canStack && ry > 1 - STACK_EDGE) {
    return {
      drop: { kind: "stack", column: column.id, index: at + 1 },
      zone: halfOf(pane.box, "bottom"),
    };
  }
  if (!canColumn) {
    return null;
  }
  const middle = (column.box.left + column.box.right) / 2;
  return x < middle
    ? atColumn(index, column.box, "left")
    : atColumn(index + 1, column.box, "right");
};
