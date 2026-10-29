import { HeaderBar } from "@avazal/ui/components/header-bar";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/chat-view";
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
    <HeaderBar className="h-9.5 gap-2.5 overflow-x-auto" size="sm">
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
    </HeaderBar>
  );
}
