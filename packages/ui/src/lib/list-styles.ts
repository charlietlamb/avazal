const INTERACTIVE_ROW =
  "rounded-md hover:bg-alpha-4 has-[[data-row-link]:focus-visible]:bg-alpha-4 data-selected:bg-alpha-4 data-cursor:bg-alpha-4 data-cursor:ring-1 data-cursor:ring-tab-edge data-cursor:ring-inset";

const COMPACT_GEOMETRY = "h-7 gap-2 px-2";

export const LIST_DENSITY = {
  row: {
    list: "flex flex-col",
    row: `${INTERACTIVE_ROW} h-9 gap-2.5 px-3`,
  },
  compact: {
    list: "flex flex-col gap-px",
    row: `${INTERACTIVE_ROW} ${COMPACT_GEOMETRY}`,
  },
  comfortable: {
    list: "flex flex-col",
    row: `${INTERACTIVE_ROW} items-start gap-2.5 px-3 py-2.5`,
  },
  divided: {
    list: "flex flex-col divide-y divide-border rounded-lg border border-border bg-raised",
    row: "gap-3 px-4 py-2",
  },
} as const;

export type ListDensity = keyof typeof LIST_DENSITY;

export const LIST_ROW_BASE = "group/row relative flex shrink-0 items-center";

export const LIST_HEADING =
  "flex h-7 shrink-0 items-end px-3 pb-1.5 font-medium text-ink-subtle text-xs leading-4";

export const LIST_ROW_LINK =
  "absolute inset-0 rounded-md outline-none focus-visible:ring-1 focus-visible:ring-tab-edge focus-visible:ring-inset group-data-cursor/row:focus-visible:ring-0";

export const LIST_ACTIONS =
  "relative z-10 flex shrink-0 items-center justify-end gap-1.5";

export const LIST_ACTIONS_REVEAL = {
  hover:
    "opacity-0 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/row:opacity-100 group-has-[[data-row-link]:focus-visible]/row:opacity-100 group-data-selected/row:opacity-100 group-data-cursor/row:opacity-100",
  always: "",
  swap: "hidden pointer-coarse:flex group-hover/row:flex group-has-[[data-row-link]:focus-visible]/row:flex group-data-selected/row:flex group-data-cursor/row:flex",
} as const;

export const LIST_META_YIELD =
  "pointer-coarse:hidden group-hover/row:hidden group-has-[[data-row-link]:focus-visible]/row:hidden group-data-selected/row:hidden group-data-cursor/row:hidden";

export const SIDEBAR_ITEM = `${COMPACT_GEOMETRY} rounded-md py-0 font-medium text-label text-ink-muted leading-4 tracking-control data-active:bg-tab-active data-active:text-ink data-active:shadow-panel data-active:ring-1 data-active:ring-tab-edge data-active:ring-inset [&_svg]:size-3.5 [&_svg]:text-icon data-active:[&_svg]:text-ink`;
