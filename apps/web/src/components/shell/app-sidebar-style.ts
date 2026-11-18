import type { CSSProperties } from "react";

export const APP_SIDEBAR_STYLE = {
  "--sidebar-width": "300px",
} as CSSProperties;

export const SIDEBAR_PANEL =
  "relative mt-10 mb-1 tabs-hidden:mt-1 flex min-w-0 flex-1 flex-col overflow-hidden pt-1 desktop:mt-0";

export const PANEL_SURFACE =
  "relative flex min-h-0 flex-1 overflow-clip rounded-pane border-thin border-(--pane-edge) bg-panel";

export const PANEL_ALONE = "shadow-panel";
