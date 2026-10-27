import { DIRECTORY_TABS, type DirectoryTab } from "@/chat/chat-view";
import { HomeTabsHeader } from "@/components/chat/home/home-tabs-header";

const LABEL: Readonly<Record<DirectoryTab, string>> = {
  people: "People",
  channels: "Channels",
  groups: "User groups",
  external: "External",
};

export function DirectoryTabs({
  active,
  counts,
}: {
  readonly active: DirectoryTab;
  readonly counts: Readonly<Record<DirectoryTab, number | null>>;
}) {
  return (
    <HomeTabsHeader
      label="Directory"
      tabs={DIRECTORY_TABS.map((tab) => ({
        active: tab === active,
        count: counts[tab],
        label: LABEL[tab],
        to: { kind: "directory", tab },
      }))}
    />
  );
}
