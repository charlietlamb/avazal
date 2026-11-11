import type { PaneDrop } from "@/panes/pane-layout";
import { openPane } from "@/panes/pane-store";
import { forgetTab } from "@/tabs/store/tab-store";

const isShown = (tab: string) =>
  document.querySelector(
    `[data-tab-id="${CSS.escape(tab)}"] [aria-current=page]`
  ) !== null;

/* A background tab moves into the pane, so its tab goes. The tab on screen is
   copied instead: closing it would drop the grid the pane lands in. */
export const openTabInPane = (tab: string, href: string, drop?: PaneDrop) => {
  const pane = openPane(href, drop);
  if (pane !== null && !isShown(tab)) {
    forgetTab(tab);
  }
  return pane;
};
