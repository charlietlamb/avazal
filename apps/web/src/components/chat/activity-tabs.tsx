import type { ActivityCounts } from "@avazal/schema/chat-api";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import {
  AtIcon,
  BellIcon,
  ChatCircleIcon,
  ChatsIcon,
  type Icon,
} from "@phosphor-icons/react";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/chat-view";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";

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
    <HeaderBar
      className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden"
      size="sm"
    >
      <HomeTabs label="Activity">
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
      </HomeTabs>
    </HeaderBar>
  );
}
