import { locatePane } from "@/panes/pane-layout";
import { mainRouter } from "@/panes/pane-routers";
import { closePane, paneLayout } from "@/panes/pane-store";
import { openBlankTab } from "@/tabs/store/tab-store";

export const openInNewTab = (href: string) => {
  openBlankTab();
  mainRouter()
    ?.navigate({ href })
    .catch(() => undefined);
};

export const movePaneToTab = (id: string) => {
  const href = locatePane(paneLayout(), id)?.pane.href;
  if (href !== undefined && closePane(id)) {
    openInNewTab(href);
  }
};
