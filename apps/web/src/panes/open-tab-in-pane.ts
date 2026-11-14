import type { PaneDrop } from "@/panes/pane-layout";
import { openPane } from "@/panes/pane-store";
import { forgetTab, shownTab } from "@/tabs/store/tab-store";

/* A background tab moves into the pane, so its tab goes. The tab on screen is
   copied instead: closing it would drop the grid the pane lands in. */
export const openTabInPane = (
  tab: string,
  href: string,
  at: PaneDrop | Element | null = null
) => {
  const pane = openPane(href, at);
  if (pane !== null && tab !== shownTab()) {
    forgetTab(tab);
  }
  return pane;
};
