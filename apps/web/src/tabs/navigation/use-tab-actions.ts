import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { useTabHref } from "@/tabs/navigation/use-tab-href";
import { rememberClosed } from "@/tabs/store/closed-tabs";
import type { OpenTab } from "@/tabs/store/tab-schema";
import {
  closeTabsRightOf,
  forgetTab,
  keepOnlyTab,
  openBlankTab,
  openTabs,
  useShownBlankTab,
} from "@/tabs/store/tab-store";

export interface TabActions {
  readonly close: (id: string) => void;
  readonly closeAll: () => void;
  readonly closeOthers: (keepId: string | null) => void;
  readonly closeRight: (id: string) => void;
}

const remembering = (href: (tab: OpenTab) => string, ids: Set<string>) => {
  for (const tab of openTabs()) {
    if (ids.has(tab.id)) {
      rememberClosed(href(tab));
    }
  }
};

export function useTabActions({
  activeId,
}: {
  readonly activeId: string | null;
}): TabActions {
  const blank = useShownBlankTab();
  const shownId = blank ?? activeId;
  const openTab = useOpenTab();
  const href = useTabHref();
  const isOpen = (id: string | null) => openTabs().some((tab) => tab.id === id);
  const leaveFor = (keepId: string | null) => {
    const kept = openTabs().find((tab) => tab.id === keepId) ?? null;
    if (kept === null) {
      openBlankTab();
      return;
    }
    openTab(kept);
  };
  const closeWhere = (closing: (tab: OpenTab, index: number) => boolean) =>
    remembering(
      href,
      new Set(
        openTabs()
          .filter(closing)
          .map((tab) => tab.id)
      )
    );
  return {
    close: (id) => {
      closeWhere((tab) => tab.id === id);
      const next = forgetTab(id);
      if (id !== shownId) {
        return;
      }
      if (next === null) {
        openBlankTab();
        return;
      }
      openTab(next);
    },
    closeOthers: (keepId) => {
      const activeClosing = shownId !== keepId && isOpen(shownId);
      closeWhere((tab) => tab.id !== keepId);
      keepOnlyTab(keepId);
      if (activeClosing) {
        leaveFor(keepId);
      }
    },
    closeRight: (id) => {
      const index = openTabs().findIndex((tab) => tab.id === id);
      const activeIndex = openTabs().findIndex((tab) => tab.id === shownId);
      closeWhere((_tab, position) => index !== -1 && position > index);
      closeTabsRightOf(id);
      if (index !== -1 && activeIndex > index) {
        leaveFor(id);
      }
    },
    closeAll: () => {
      const wasOpen = isOpen(shownId);
      closeWhere(() => true);
      keepOnlyTab(null);
      if (wasOpen) {
        openBlankTab();
      }
    },
  };
}
