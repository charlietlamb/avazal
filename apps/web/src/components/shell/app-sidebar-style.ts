import type { CSSProperties } from "react";

export const APP_SIDEBAR_STYLE = {
  "--sidebar-width": "300px",
} as CSSProperties;

export const SIDEBAR_PANEL =
  "relative mt-12 mb-2 tabs-hidden:mt-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-l-panel border-thin border-border bg-fill-card pt-1 desktop:mt-0 in-data-panes-split:border-transparent in-data-panes-split:bg-transparent";

export const PANEL_SURFACE =
  "relative flex min-h-0 flex-1 overflow-clip rounded-panel border-thin border-border bg-panel";

export const PANEL_JOINED =
  "-ml-(--radius-panel) border-l-transparent pl-[calc(var(--radius-panel)-0.5px)]";

export const PANEL_ALONE = "shadow-panel";

/* The focused card in a split: its own rounded hairline in the foreground tone. */
export const PANEL_FOCUSED = "border-foreground/45";
