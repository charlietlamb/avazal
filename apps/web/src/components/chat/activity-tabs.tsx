import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/chat-view";
import { HeaderMoreButton } from "@/components/chat/header-more-button";
import { HomeTabsHeader } from "@/components/chat/home/home-tabs-header";

const LABEL: Record<ShownActivityTab, string> = {
  all: "All",
  dms: "DMs",
  mentions: "Mentions",
  threads: "Threads",
};

export function ActivityTabs({
  active,
  counts,
}: {
  readonly active: ShownActivityTab;
  readonly counts: Readonly<Record<ShownActivityTab, number | null>>;
}) {
  return (
    <HomeTabsHeader
      label="Activity"
      tabs={ACTIVITY_TABS.map((tab) => ({
        active: tab === active,
        count: counts[tab],
        label: LABEL[tab],
        to: { kind: "activity", tab },
      }))}
    >
      <HeaderMoreButton label="Activity options" />
    </HomeTabsHeader>
  );
}
