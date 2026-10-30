import { useEffectEvent, useLayoutEffect } from "react";
import type { OpenTab } from "@/tabs/tab-model";
import {
  ensureTab,
  rememberOpenTab,
  useOpenTabs,
  useShownBlankTab,
} from "@/tabs/tab-store";

export function useEnsureTab(
  tab: OpenTab | null,
  remember: (tab: OpenTab) => void = rememberOpenTab
) {
  const tabs = useOpenTabs();
  const blank = useShownBlankTab();
  const present = tab !== null && tabs.some((open) => open.id === tab.id);
  const key = tab === null ? null : JSON.stringify(tab);
  const keep = useEffectEvent((isPresent: boolean) => {
    if (tab !== null) {
      ensureTab(tab, isPresent, remember);
    }
  });
  useLayoutEffect(() => {
    if (key !== null && blank === null) {
      keep(present);
    }
  }, [key, present, blank]);
}
