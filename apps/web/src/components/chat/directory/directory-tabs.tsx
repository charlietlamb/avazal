import { DIRECTORY_TABS, type DirectoryTab } from "@/chat/chat-view";
import { InvitationsLink } from "@/components/chat/directory/invitations-link";
import { HomeHeader } from "@/components/chat/home/home-header";
import { UnderlineTabs } from "@/components/chat/underline-tabs";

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
        <UnderlineTabs
          label="Directory"
          tabs={DIRECTORY_TABS.map((tab) => ({
            active: tab === active,
            count: counts[tab],
            label: LABEL[tab],
            to: { kind: "directory", tab },
          }))}
        />
        <InvitationsLink />
      </span>
    </HomeHeader>
  );
}
