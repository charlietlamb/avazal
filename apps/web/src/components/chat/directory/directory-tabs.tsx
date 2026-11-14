import { DIRECTORY_TABS, type DirectoryTab } from "@/chat/view/chat-view";
import { InvitationsLink } from "@/components/chat/directory/invitations-link";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";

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
    <HomeTabBar aside={<InvitationsLink />} label="Directory">
      {DIRECTORY_TABS.map((tab) => (
        <HomeTab
          active={tab === active}
          count={counts[tab]}
          key={tab}
          to={{ kind: "directory", tab }}
        >
          {LABEL[tab]}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}
