import type { ActivityCounts } from "@avazal/schema/chat/api/read";
import {
  AtIcon,
  BellIcon,
  ChatCircleIcon,
  ChatsIcon,
  type Icon,
  TrayIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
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

const ICONS: Record<ShownActivityTab, Icon> = {
  unread: TrayIcon,
  all: BellIcon,
  dms: ChatCircleIcon,
  mentions: AtIcon,
  threads: ChatsIcon,
};

export function ActivityTabs({
  aside,
  active,
  counts,
  unread,
}: {
  readonly active: ShownActivityTab;
  readonly aside?: ReactNode;
  readonly counts: ActivityCounts | null;
  readonly unread: number;
}) {
  return (
    <HomeTabBar aside={aside} label="Activity">
      {ACTIVITY_TABS.map((tab) => (
        <HomeTab
          active={tab === active}
          count={tab === "unread" ? unread : (counts?.[tab] ?? null)}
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
