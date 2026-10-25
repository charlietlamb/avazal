import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/chat-view";
import { UnderlineTabs } from "@/components/chat/underline-tabs";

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
    <UnderlineTabs
      label="Activity"
      tabs={ACTIVITY_TABS.map((tab) => ({
        active: tab === active,
        count: counts[tab],
        label: LABEL[tab],
        to: { kind: "activity", tab },
      }))}
    />
  );
}
