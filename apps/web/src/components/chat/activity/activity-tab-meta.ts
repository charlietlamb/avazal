import {
  AtIcon,
  BellIcon,
  ChatCircleIcon,
  ChatsIcon,
  type Icon,
  TrayIcon,
} from "@phosphor-icons/react";
import type { ShownActivityTab } from "@/chat/view/chat-view";

export const ACTIVITY_TAB_LABEL: Record<ShownActivityTab, string> = {
  unread: "Unread",
  all: "All",
  dms: "DMs",
  mentions: "Mentions",
  threads: "Threads",
};

export const ACTIVITY_TAB_ICON: Record<ShownActivityTab, Icon> = {
  unread: TrayIcon,
  all: BellIcon,
  dms: ChatCircleIcon,
  mentions: AtIcon,
  threads: ChatsIcon,
};
