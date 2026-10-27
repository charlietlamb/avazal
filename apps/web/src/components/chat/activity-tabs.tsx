import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/chat-view";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";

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
    <HomeHeader className="gap-2.5">
      <HomeTabs label="Activity">
        {ACTIVITY_TABS.map((tab) => (
          <HomeTab
            active={tab === active}
            count={counts[tab]}
            key={tab}
            to={{ kind: "activity", tab }}
          >
            {LABEL[tab]}
          </HomeTab>
        ))}
      </HomeTabs>
    </HomeHeader>
  );
}
