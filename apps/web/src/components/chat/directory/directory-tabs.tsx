import { DIRECTORY_TABS, type DirectoryTab } from "@/chat/chat-view";
import { InvitationsLink } from "@/components/chat/directory/invitations-link";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";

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
    <HomeHeader>
      <span className="flex gap-4.5 self-stretch">
        <HomeTabs label="Directory">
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
        </HomeTabs>
        <InvitationsLink />
      </span>
    </HomeHeader>
  );
}
