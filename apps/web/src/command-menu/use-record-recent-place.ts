import { useRouterState } from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import {
  type RecentPlace,
  recordRecentPlace,
} from "@/command-menu/recent-places";
import {
  isChatTab,
  isDocumentTab,
  isHomeTab,
  isSectionTab,
  type OpenTab,
} from "@/tabs/tab-model";
import { useOpenTabs } from "@/tabs/tab-store";

const searchParam = (search: Record<string, unknown>, name: string) => {
  const value = search[name];
  return typeof value === "string" ? value : null;
};

const shownPlace = (
  tabs: readonly OpenTab[],
  conversation: string | null,
  thread: string | null
): RecentPlace | null => {
  for (const tab of tabs) {
    if (isSectionTab(tab) || isDocumentTab(tab) || isHomeTab(tab)) {
      continue;
    }
    const id = isChatTab(tab) ? conversation : thread;
    if (tab.id === id) {
      return tab;
    }
  }
  return null;
};

export function useRecordRecentPlace() {
  const conversation = useRouterState({
    select: (state) => searchParam(state.location.search, "conversation"),
  });
  const thread = useRouterState({
    select: (state) => searchParam(state.location.search, "thread"),
  });
  const place = shownPlace(useOpenTabs(), conversation, thread);
  useLayoutEffect(() => {
    if (place !== null) {
      recordRecentPlace(place);
    }
  }, [place]);
}
