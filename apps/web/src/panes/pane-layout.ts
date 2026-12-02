import { Schema } from "effect";

const ThreadSource = Schema.Struct({
  card: Schema.String,
  place: Schema.String,
});

export type ThreadSource = typeof ThreadSource.Type;

/* `size` is a flex weight: siblings share space in proportion to it. */
export const Pane = Schema.Struct({
  id: Schema.String,
  href: Schema.String,
  size: Schema.optional(Schema.Number),
  pinned: Schema.optional(Schema.Boolean),
  threadSource: Schema.optional(ThreadSource),
});
export type Pane = typeof Pane.Type;

export const PaneColumn = Schema.Struct({
  id: Schema.String,
  panes: Schema.Array(Pane),
  size: Schema.optional(Schema.Number),
});
export type PaneColumn = typeof PaneColumn.Type;

/* `main` is the weight layouts gave the main surface before it became a card
   in its own column; withMain moves it there. */
export const PaneLayout = Schema.Struct({
  columns: Schema.Array(PaneColumn),
  main: Schema.optional(Schema.Number),
  parked: Schema.optional(Schema.Array(Pane)),
});
export type PaneLayout = typeof PaneLayout.Type;

export const EMPTY_LAYOUT: PaneLayout = { columns: [] };

/* Main plus three panes; the grid's width can allow fewer (see roomFor). */
export const MAX_PANES = 3;

export const MAIN_PANE = "main";

/* The main card's column until the card is moved into another. */
export const MAIN_COLUMN = "main-column";

/* The main surface starts wider than the panes beside it (Paper MP1: 460 vs 330). */
const MAIN_WEIGHT = 1.4;

/* `column` adds a new full-height column before `index`, counting the main
   card's column (see withMain); `stack` splits a column. */
export type PaneDrop =
  | { readonly kind: "column"; readonly index: number }
  | { readonly kind: "stack"; readonly column: string; readonly index: number };

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

export const newPane = (href: string): Pane => ({ id: newId("pane"), href });

const MAIN_CARD: Pane = { id: MAIN_PANE, href: "" };

export const holdsMain = (column: PaneColumn) =>
  column.panes.some((pane) => pane.id === MAIN_PANE);

/* The layout with the main card placed: a leading column of its own unless
   panes were already put around it. */
export const withMain = (layout: PaneLayout): PaneLayout => {
  if (layout.columns.some(holdsMain)) {
    return layout;
  }
  const { main, ...rest } = layout;
  return {
    ...rest,
    columns: [
      { id: MAIN_COLUMN, panes: [MAIN_CARD], size: main ?? MAIN_WEIGHT },
      ...layout.columns,
    ],
  };
};

/* The split panes, never the main card. */
export const panesOf = (layout: PaneLayout): readonly Pane[] =>
  layout.columns
    .flatMap((column) => column.panes)
    .filter((pane) => pane.id !== MAIN_PANE);

/* Columns beside the main card's column. */
export const sideColumns = (layout: PaneLayout) =>
  layout.columns.filter((column) => !holdsMain(column)).length;

export const isFull = (layout: PaneLayout) =>
  panesOf(layout).length >= MAX_PANES;

export const appendDrop = (layout: PaneLayout): PaneDrop => ({
  kind: "column",
  index: withMain(layout).columns.length,
});

export type SplitSide = "right" | "down";

/* Paper MP6 Split right / Split down: a new column just right of the card, or
   a new card just under it in its column. */
export const splitDrop = (
  given: PaneLayout,
  id: string,
  side: SplitSide
): PaneDrop | null => {
  const layout = withMain(given);
  const index = layout.columns.findIndex((column) =>
    column.panes.some((pane) => pane.id === id)
  );
  const column = layout.columns[index];
  if (column === undefined) {
    return null;
  }
  return side === "right"
    ? { kind: "column", index: index + 1 }
    : {
        kind: "stack",
        column: column.id,
        index: column.panes.findIndex((pane) => pane.id === id) + 1,
      };
};

export const openDrop = (layout: PaneLayout, from: string | null): PaneDrop =>
  (from === null ? null : splitDrop(layout, from, "right")) ??
  appendDrop(layout);

const clamp = (index: number, length: number) =>
  Math.max(0, Math.min(index, length));

export const insertPane = (
  given: PaneLayout,
  pane: Pane,
  drop: PaneDrop,
  columnId = newId("col")
): PaneLayout => {
  const layout = pane.id === MAIN_PANE ? given : withMain(given);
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

/* Flex only hands out all the free space when the weights add up to at least
   one, so the survivors of a close are scaled back up to fill it. */
const filled = <T extends { readonly size?: number }>(
  items: readonly T[],
  weight: (item: T) => number
): readonly T[] => {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  return total >= 1
    ? items
    : items.map((item) => ({ ...item, size: weight(item) / total }));
};

/* The layout without `id`, the main card's column kept, the rest filling the gap. */
const takeOut = (layout: PaneLayout, id: string): PaneLayout => ({
  ...layout,
  columns: filled(
    layout.columns
      .map((column) => ({
        ...column,
        panes: filled(
          column.panes.filter((pane) => pane.id !== id),
          (pane) => pane.size ?? 1
        ),
      }))
      .filter((column) => column.panes.length > 0),
    columnWeight
  ),
});

/* Taking out the last pane leaves no split at all. */
export const removePane = (layout: PaneLayout, id: string): PaneLayout => {
  if (id === MAIN_PANE) {
    return layout;
  }
  const next = takeOut(layout, id);
  if (panesOf(next).length !== 0) {
    return next;
  }
  return next.parked?.length ? { ...next, columns: [] } : EMPTY_LAYOUT;
};

export const locatePane = (layout: PaneLayout, id: string) => {
  for (const [column, { panes }] of layout.columns.entries()) {
    const row = panes.findIndex((pane) => pane.id === id);
    if (row !== -1) {
      return { column, row, pane: panes[row] as Pane };
    }
  }
  return null;
};

/* Indices in `drop` refer to the layout (with main placed) before the move. */
export const movePane = (
  given: PaneLayout,
  id: string,
  drop: PaneDrop,
  columnId = newId("col")
): PaneLayout => {
  const layout = withMain(given);
  const at = locatePane(layout, id);
  if (at === null) {
    return given;
  }
  const from = layout.columns[at.column] as PaneColumn;
  const alone = from.panes.length === 1;
  const { size: _, ...moved } = at.pane;
  const without = takeOut(layout, id);
  if (drop.kind === "stack" && drop.column === from.id) {
    if (alone) {
      return given;
    }
    const index = at.row < drop.index ? drop.index - 1 : drop.index;
    return insertPane(without, moved, { ...drop, index });
  }
  const adjusted: PaneDrop =
    drop.kind === "column" && alone && at.column < drop.index
      ? { kind: "column", index: drop.index - 1 }
      : drop;
  return insertPane(without, moved, adjusted, columnId);
};

export const moveBeside = (
  layout: PaneLayout,
  id: string,
  from: string | null
): PaneLayout => {
  const pane = locatePane(layout, id)?.pane;
  if (pane === undefined || pane.pinned || from === null || from === id) {
    return layout;
  }
  const moved = movePane(layout, id, openDrop(layout, from));
  return sameShape(moved, layout) ? layout : moved;
};

const shape = (layout: PaneLayout) =>
  withMain(layout).columns.map((column) =>
    column.panes.map((pane) => pane.id).join(",")
  );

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

export const pinPane = (layout: PaneLayout, id: string): PaneLayout =>
  mapPanes(layout, (pane) =>
    pane.id === id ? { ...pane, pinned: true, threadSource: undefined } : pane
  );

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

/* Weights keyed by column or pane id; anything missing keeps its weight. */
export const setWeights = (
  layout: PaneLayout,
  weights: Readonly<Record<string, number>>
): PaneLayout => ({
  ...layout,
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
  ...layout,
  columns: layout.columns.map(({ id, panes }) => ({
    id,
    panes: panes.map(({ size: _, ...pane }) => pane),
  })),
});

export const columnWeight = (column: PaneColumn) =>
  column.size ?? (column.id === MAIN_COLUMN ? MAIN_WEIGHT : 1);

/* Narrowest a surface may be squeezed by resizing or by opening another pane. */
export const MIN_MAIN_WIDTH = 360;
export const MIN_PANE_WIDTH = 280;
export const MIN_PANE_HEIGHT = 160;
/* The gap between cards, where the resizers sit. */
export const PANE_GAP = 8;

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
    !fitsSideBySide(sideColumns(layout) + 1, width)
  ) {
    return "tight";
  }
  return "open";
};

export const weightOf = (layout: PaneLayout, key: string): number => {
  for (const column of withMain(layout).columns) {
    if (column.id === key) {
      return columnWeight(column);
    }
    const pane = column.panes.find(({ id }) => id === key);
    if (pane !== undefined) {
      return pane.size ?? 1;
    }
  }
  return 1;
};

/* Reading order for focus moves: columns left to right, top to bottom. */
export const focusOrder = (layout: PaneLayout): readonly string[] =>
  withMain(layout).columns.flatMap((column) =>
    column.panes.map((pane) => pane.id)
  );

export const stepFocus = (
  layout: PaneLayout,
  current: string,
  by: 1 | -1
): string => {
  const order = focusOrder(layout);
  const index = Math.max(0, order.indexOf(current));
  return order[(index + by + order.length) % order.length] ?? MAIN_PANE;
};
