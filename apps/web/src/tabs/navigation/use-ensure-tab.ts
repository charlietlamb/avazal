import { useEffectEvent, useLayoutEffect } from "react";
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
  const tabs = useOpenTabs();
  const blank = useShownBlankTab();
  const dismissed = useDismissedTab();
  const present = tab !== null && tabs.some((open) => open.id === tab.id);
  const closed = !present && tab !== null && dismissed === tab.id;
  const key = tab === null ? null : JSON.stringify(tab);
  const keep = useEffectEvent(() => {
    if (tab !== null) {
      ensureTab(tab, remember);
    }
  });
  useLayoutEffect(() => {
    if (key !== null && blank === null && !closed) {
      keep();
    }
  }, [key, present, blank, closed]);
}
