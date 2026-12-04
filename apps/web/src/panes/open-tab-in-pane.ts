import type { PaneDrop } from "@/panes/pane-layout";
import { openPane } from "@/panes/pane-store";
import { forgetTab, shownTab } from "@/tabs/store/tab-store";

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
