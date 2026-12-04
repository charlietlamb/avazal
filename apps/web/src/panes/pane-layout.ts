import { Schema } from "effect";

const ThreadSource = Schema.Struct({
  card: Schema.String,
  place: Schema.String,
});

export type ThreadSource = typeof ThreadSource.Type;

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

export const PaneLayout = Schema.Struct({
  columns: Schema.Array(PaneColumn),
  main: Schema.optional(Schema.Number),
  parked: Schema.optional(Schema.Array(Pane)),
});
export type PaneLayout = typeof PaneLayout.Type;

export const EMPTY_LAYOUT: PaneLayout = { columns: [] };

export const MAX_PANES = 3;

export const MAIN_PANE = "main";

export const MAIN_COLUMN = "main-column";

const MAIN_WEIGHT = 1.4;

export type PaneDrop =
  | { readonly kind: "column"; readonly index: number }
  | { readonly kind: "stack"; readonly column: string; readonly index: number };

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

export const newPane = (href: string): Pane => ({ id: newId("pane"), href });

const MAIN_CARD: Pane = { id: MAIN_PANE, href: "" };

export const holdsMain = (column: PaneColumn) =>
  column.panes.some((pane) => pane.id === MAIN_PANE);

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

export const panesOf = (layout: PaneLayout): readonly Pane[] =>
  layout.columns
    .flatMap((column) => column.panes)
    .filter((pane) => pane.id !== MAIN_PANE);

export const sideColumns = (layout: PaneLayout) =>
  layout.columns.filter((column) => !holdsMain(column)).length;

export const isFull = (layout: PaneLayout) =>
  panesOf(layout).length >= MAX_PANES;

export const appendDrop = (layout: PaneLayout): PaneDrop => ({
  kind: "column",
  index: withMain(layout).columns.length,
});

export type SplitSide = "right" | "down";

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

const filled = <T extends { readonly size?: number }>(
  items: readonly T[],
  weight: (item: T) => number
): readonly T[] => {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  return total >= 1
    ? items
    : items.map((item) => ({ ...item, size: weight(item) / total }));
};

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

export const MIN_MAIN_WIDTH = 360;
export const MIN_PANE_WIDTH = 280;
export const MIN_PANE_HEIGHT = 160;
export const PANE_GAP = 8;

export const fitsSideBySide = (columns: number, width: number) =>
  MIN_MAIN_WIDTH + columns * (MIN_PANE_WIDTH + PANE_GAP) <= width;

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
