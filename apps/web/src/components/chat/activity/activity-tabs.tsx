import type { ActivityCounts } from "@avazal/schema/chat/api/read";
import {
  AtIcon,
  BellIcon,
  ChatCircleIcon,
  ChatsIcon,
  type Icon,
} from "@phosphor-icons/react";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";

const LABEL: Record<ShownActivityTab, string> = {
  all: "All",
  dms: "DMs",
  mentions: "Mentions",
  threads: "Threads",
};

const ICONS: Record<ShownActivityTab, Icon> = {
  all: BellIcon,
  dms: ChatCircleIcon,
  mentions: AtIcon,
  threads: ChatsIcon,
};

export function ActivityTabs({
  active,
  counts,
}: {
  readonly active: ShownActivityTab;
  readonly counts: ActivityCounts | null;
}) {
  return (
    <HomeTabBar label="Activity">
      {ACTIVITY_TABS.map((tab) => (
        <HomeTab
          active={tab === active}
          count={counts?.[tab] ?? null}
          icon={ICONS[tab]}
          key={tab}
          to={{ kind: "activity", tab }}
        >
          {LABEL[tab]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}
