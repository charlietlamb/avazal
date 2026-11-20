import type { ReactNode } from "react";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import {
  ACTIVITY_TAB_ICON,
  ACTIVITY_TAB_LABEL,
} from "@/components/chat/activity/activity-tab-meta";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";

export function ActivityTabs({
  active,
  aside,
  countOf,
}: {
  readonly active: ShownActivityTab;
  readonly aside?: ReactNode;
  readonly countOf: (tab: ShownActivityTab) => number | null;
}) {
  return (
    <HomeTabBar aside={aside} label="Notifications">
      {ACTIVITY_TABS.map((tab) => (
        <HomeTab
          active={tab === active}
          count={countOf(tab)}
          icon={ACTIVITY_TAB_ICON[tab]}
          key={tab}
          to={{ kind: "activity", tab }}
        >
          {ACTIVITY_TAB_LABEL[tab]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}
