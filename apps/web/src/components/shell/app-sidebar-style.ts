import type { CSSProperties } from "react";

export const APP_SIDEBAR_STYLE = {
  "--sidebar-width": "300px",
} as CSSProperties;

export const SIDEBAR_PANEL =
  "relative mt-10 mb-1 tabs-hidden:mt-1 flex min-w-0 flex-1 flex-col overflow-hidden pt-1 desktop:mt-0";

export const PANEL_SURFACE =
  "relative flex min-h-0 flex-1 overflow-clip rounded-pane border-thin border-border bg-panel";

export const PANEL_ALONE = "shadow-panel";

/* The focused card in a split: one quiet step brighter than an idle edge. */
export const PANEL_FOCUSED = "border-foreground/17";
