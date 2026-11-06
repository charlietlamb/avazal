import { useLayoutEffect } from "react";
import { recordRecentPlace } from "@/command-menu/recent-places";
import { isBlankTab, type Section } from "@/tabs/tab-schema";
import { setCurrentTab, useOpenTabs, useShownBlankTab } from "@/tabs/tab-store";

export function useActiveTab(section: Section | null, pageId: string | null) {
  const tabs = useOpenTabs(section);
  const blank = useShownBlankTab();
  const activeId = blank ?? pageId;
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? null;
  useLayoutEffect(() => {
    if (activeTab !== null && !isBlankTab(activeTab)) {
      setCurrentTab(activeTab.id);
      recordRecentPlace(activeTab);
    }
  }, [activeTab]);
  return { activeId, blank, tabs };
}
