import { forgetTab, keepOnlyTab, openTabs } from "@/tabs/tab-store";
import { useOpenTab } from "@/tabs/use-open-tab";

export interface TabActions {
  readonly close: (id: string) => void;
  readonly closeAll: () => void;
  readonly closeOthers: () => void;
}

export function useTabActions({
  activeId,
  onEmpty,
}: {
  readonly activeId: string | null;
  readonly onEmpty: () => void;
}): TabActions {
  const openTab = useOpenTab();
  return {
    close: (id) => {
      const next = forgetTab(id);
      if (id !== activeId) {
        return;
      }
      if (next === null) {
        onEmpty();
        return;
      }
      openTab(next);
    },
    closeOthers: () => keepOnlyTab(activeId),
    closeAll: () => {
      const wasOpen = openTabs().some((tab) => tab.id === activeId);
      keepOnlyTab(null);
      if (wasOpen) {
        onEmpty();
      }
    },
  };
}
