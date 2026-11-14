import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";

const LABEL: Record<ShownActivityTab, string> = {
  unread: "Unread",
  all: "All",
  dms: "DMs",
  mentions: "Mentions",
  threads: "Threads",
};

export function ActivityTabs({
  active,
  countOf,
}: {
  readonly active: ShownActivityTab;
  readonly countOf: (tab: ShownActivityTab) => number | null;
}) {
  return (
    <HomeTabBar label="Activity">
      {ACTIVITY_TABS.map((tab) => (
        <HomeTab
          active={tab === active}
          count={countOf(tab)}
          key={tab}
          to={{ kind: "activity", tab }}
        >
          {LABEL[tab]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}
