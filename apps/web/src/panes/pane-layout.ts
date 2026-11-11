import { Schema } from "effect";

/* `size` is a flex weight: siblings share space in proportion to it. */
export const Pane = Schema.Struct({
  id: Schema.String,
  href: Schema.String,
  size: Schema.optional(Schema.Number),
});
export type Pane = typeof Pane.Type;

export const PaneColumn = Schema.Struct({
  id: Schema.String,
  panes: Schema.Array(Pane),
  size: Schema.optional(Schema.Number),
});
export type PaneColumn = typeof PaneColumn.Type;

export const PaneLayout = Schema.Struct({
  columns: Schema.Array(PaneColumn),
  main: Schema.optional(Schema.Number),
});
export type PaneLayout = typeof PaneLayout.Type;

export const EMPTY_LAYOUT: PaneLayout = { columns: [] };

/* Main plus three panes; the grid's width can allow fewer (see roomFor). */
export const MAX_PANES = 3;

export const MAIN_PANE = "main";

/* The main surface starts wider than the panes beside it (Paper MP1: 460 vs 330). */
export const MAIN_WEIGHT = 1.4;

/* `column` adds a new full-height column before `index`; `stack` splits a column. */
export type PaneDrop =
  | { readonly kind: "column"; readonly index: number }
  | { readonly kind: "stack"; readonly column: string; readonly index: number };

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

export const newPane = (href: string): Pane => ({ id: newId("pane"), href });

/* Settings is window-level and the calendar week can't work at 280px, so they
   only ever open in the main view. */
const MAIN_ONLY = ["/settings", "/calendar"];
const QUERY_OR_HASH = /[?#]/;

export const opensAsPane = (href: string) => {
  const path = href.split(QUERY_OR_HASH)[0] ?? "";
  return !MAIN_ONLY.some(
    (root) => path === root || path.startsWith(`${root}/`)
  );
};

const panesOf = (layout: PaneLayout): readonly Pane[] =>
  layout.columns.flatMap((column) => column.panes);

export const isFull = (layout: PaneLayout) =>
  panesOf(layout).length >= MAX_PANES;

export const appendDrop = (layout: PaneLayout): PaneDrop => ({
  kind: "column",
  index: layout.columns.length,
});

const clamp = (index: number, length: number) =>
  Math.max(0, Math.min(index, length));

export const insertPane = (
  layout: PaneLayout,
  pane: Pane,
  drop: PaneDrop,
  columnId = newId("col")
): PaneLayout => {
  const target =
    drop.kind === "stack"
      ? layout.columns.find((column) => column.id === drop.column)
      : undefined;
  if (target === undefined) {
    const index = drop.kind === "column" ? drop.index : layout.columns.length;
    return {
      ...layout,
      columns: layout.columns.toSpliced(
        clamp(index, layout.columns.length),
        0,
        { id: columnId, panes: [pane] }
      ),
    };
  }
  return {
    ...layout,
    columns: layout.columns.map((column) =>
      column === target
        ? {
            ...column,
            panes: column.panes.toSpliced(
              clamp(drop.index, column.panes.length),
              0,
              pane
            ),
          }
        : column
    ),
  };
};

export const removePane = (layout: PaneLayout, id: string): PaneLayout => ({
  ...layout,
  columns: layout.columns
    .map((column) => ({
      ...column,
      panes: column.panes.filter((pane) => pane.id !== id),
    }))
    .filter((column) => column.panes.length > 0),
});

export const locatePane = (layout: PaneLayout, id: string) => {
  for (const [column, { panes }] of layout.columns.entries()) {
    const row = panes.findIndex((pane) => pane.id === id);
    if (row !== -1) {
      return { column, row, pane: panes[row] as Pane };
    }
  }
  return null;
};

/* Indices in `drop` refer to the layout before the move. */
export const movePane = (
  layout: PaneLayout,
  id: string,
  drop: PaneDrop,
  columnId = newId("col")
): PaneLayout => {
  const at = locatePane(layout, id);
  if (at === null) {
    return layout;
  }
  const from = layout.columns[at.column] as PaneColumn;
  const alone = from.panes.length === 1;
  const { size: _, ...moved } = at.pane;
  if (drop.kind === "stack" && drop.column === from.id) {
    if (alone) {
      return layout;
    }
    const index = at.row < drop.index ? drop.index - 1 : drop.index;
    return insertPane(removePane(layout, id), moved, { ...drop, index });
  }
  const adjusted: PaneDrop =
    drop.kind === "column" && alone && at.column < drop.index
      ? { kind: "column", index: drop.index - 1 }
      : drop;
  return insertPane(removePane(layout, id), moved, adjusted, columnId);
};

const shape = (layout: PaneLayout) =>
  layout.columns.map((column) => column.panes.map((pane) => pane.id).join(","));

export const sameShape = (a: PaneLayout, b: PaneLayout) =>
  shape(a).join("|") === shape(b).join("|");

const mapPanes = (
  layout: PaneLayout,
  update: (pane: Pane) => Pane
): PaneLayout => ({
  ...layout,
  columns: layout.columns.map((column) => ({
    ...column,
    panes: column.panes.map(update),
  })),
});

export const setPaneHref = (
  layout: PaneLayout,
  id: string,
  href: string
): PaneLayout => {
  const at = locatePane(layout, id);
  if (at === null || at.pane.href === href) {
    return layout;
  }
  return mapPanes(layout, (pane) =>
    pane.id === id ? { ...pane, href } : pane
  );
};

/* Weights keyed by column id, pane id or MAIN_PANE; anything missing keeps its weight. */
export const setWeights = (
  layout: PaneLayout,
  weights: Readonly<Record<string, number>>
): PaneLayout => ({
  main: weights[MAIN_PANE] ?? layout.main,
  columns: layout.columns.map((column) => ({
    ...column,
    size: weights[column.id] ?? column.size,
    panes: column.panes.map((pane) => ({
      ...pane,
      size: weights[pane.id] ?? pane.size,
    })),
  })),
});

export const evenOut = (layout: PaneLayout): PaneLayout => ({
  columns: layout.columns.map(({ id, panes }) => ({
    id,
    panes: panes.map(({ id: paneId, href }) => ({ id: paneId, href })),
  })),
});

/* Narrowest a surface may be squeezed by resizing or by opening another pane. */
export const MIN_MAIN_WIDTH = 360;
export const MIN_PANE_WIDTH = 280;
export const MIN_PANE_HEIGHT = 160;
/* The gap between cards, where the resizers sit. */
const PANE_GAP = 6;

/* Whether main and `columns` pane columns all fit at their minimums in `width`. */
export const fitsSideBySide = (columns: number, width: number) =>
  MIN_MAIN_WIDTH + columns * (MIN_PANE_WIDTH + PANE_GAP) <= width;

/* Why another pane can or can't open: the pane cap, or no width for another column.
   A narrow window shows one pane at a time, so width never blocks it there. */
export type PaneRoom = "open" | "full" | "tight";

export const roomFor = (
  layout: PaneLayout,
  width: number | null,
  oneAtATime: boolean
): PaneRoom => {
  if (isFull(layout)) {
    return "full";
  }
  if (
    !oneAtATime &&
    width !== null &&
    !fitsSideBySide(layout.columns.length + 1, width)
  ) {
    return "tight";
  }
  return "open";
};

export const weightOf = (layout: PaneLayout, key: string): number => {
  if (key === MAIN_PANE) {
    return layout.main ?? MAIN_WEIGHT;
  }
  for (const column of layout.columns) {
    if (column.id === key) {
      return column.size ?? 1;
    }
    const pane = column.panes.find(({ id }) => id === key);
    if (pane !== undefined) {
      return pane.size ?? 1;
    }
  }
  return 1;
};

/* Reading order for focus moves: main first, then columns left to right, top to bottom. */
export const focusOrder = (layout: PaneLayout): readonly string[] => [
  MAIN_PANE,
  ...panesOf(layout).map((pane) => pane.id),
];

export const stepFocus = (
  layout: PaneLayout,
  current: string,
  by: 1 | -1
): string => {
  const order = focusOrder(layout);
  const index = Math.max(0, order.indexOf(current));
  return order[(index + by + order.length) % order.length] ?? MAIN_PANE;
};
