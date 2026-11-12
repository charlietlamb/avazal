import { locatePane } from "@/panes/pane-layout";
import { mainRouter } from "@/panes/pane-routers";
import { closePane, paneLayout } from "@/panes/pane-store";
import { openBlankTab } from "@/tabs/store/tab-store";

/* A fresh tab takes the next navigation, so the place lands in it. */
export const openInNewTab = (href: string) => {
  openBlankTab();
  mainRouter()
    ?.navigate({ href })
    .catch(() => undefined);
};

/* Closed first, so the split it leaves stays with the tab it came from. */
export const movePaneToTab = (id: string) => {
  const href = locatePane(paneLayout(), id)?.pane.href;
  if (href !== undefined && closePane(id)) {
    openInNewTab(href);
  }
};
