import { useLayoutEffect } from "react";
import { recordRecentPlace } from "@/command-menu/recent/recent-places";
import { showTabPanes } from "@/panes/pane-store";
import { isBlankTab, type Section } from "@/tabs/store/tab-schema";
import {
  setCurrentTab,
  useOpenTabs,
  useShownBlankTab,
} from "@/tabs/store/tab-store";

export function useActiveTab(section: Section | null, pageId: string | null) {
  const tabs = useOpenTabs(section);
  const blank = useShownBlankTab();
  const activeId = blank ?? pageId;
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? null;
  useLayoutEffect(() => {
    if (activeId !== null) {
      showTabPanes(activeId);
    }
  }, [activeId]);
  useLayoutEffect(() => {
    if (activeTab !== null && !isBlankTab(activeTab)) {
      setCurrentTab(activeTab.id);
      recordRecentPlace(activeTab);
    }
  }, [activeTab]);
  return { activeId, blank, tabs };
}
