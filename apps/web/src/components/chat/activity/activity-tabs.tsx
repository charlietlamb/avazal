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
