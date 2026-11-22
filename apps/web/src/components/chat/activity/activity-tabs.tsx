import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import { HomeTab } from "@/components/chat/home/home-tab";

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
  return ACTIVITY_TABS.map((tab) => (
    <HomeTab
      active={tab === active}
      key={tab}
      to={{ kind: "activity", tab }}
      unseen={tab === active ? null : countOf(tab)}
    >
      {LABEL[tab]}
    </HomeTab>
  ));
}
