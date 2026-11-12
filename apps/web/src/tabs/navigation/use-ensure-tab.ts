import { useEffectEvent, useLayoutEffect } from "react";
import { usePaneId } from "@/panes/pane-context";
import { MAIN_PANE } from "@/panes/pane-layout";
import { reportPaneTab } from "@/panes/pane-store";
import type { OpenTab } from "@/tabs/store/tab-schema";
import {
  ensureTab,
  rememberOpenTab,
  useDismissedTab,
  useOpenTabs,
  useShownBlankTab,
} from "@/tabs/store/tab-store";

export function useEnsureTab(
  tab: OpenTab | null,
  remember: (tab: OpenTab) => void = rememberOpenTab
) {
  const pane = usePaneId();
  const tabs = useOpenTabs();
  const blank = useShownBlankTab();
  const dismissed = useDismissedTab();
  const present = tab !== null && tabs.some((open) => open.id === tab.id);
  const closed = !present && tab !== null && dismissed === tab.id;
  const key = tab === null ? null : JSON.stringify(tab);
  const keep = useEffectEvent(() => {
    if (tab === null) {
      return;
    }
    /* Panes never touch the tab bar; the pane header shows the tab instead. */
    if (pane === null) {
      ensureTab(tab, remember);
    }
    reportPaneTab(pane ?? MAIN_PANE, tab);
  });
  useLayoutEffect(() => {
    if (key !== null && (pane !== null || (blank === null && !closed))) {
      keep();
    }
  }, [key, pane, present, blank, closed]);
}
