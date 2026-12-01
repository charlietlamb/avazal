import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import {
  GlobeIcon,
  HashIcon,
  type Icon,
  UsersIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { DIRECTORY_TABS, type DirectoryTab } from "@/chat/view/chat-view";
import { InvitationsLink } from "@/components/chat/directory/invitations-link";
import { ChatLink } from "@/components/chat/chat-link";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabs } from "@/components/chat/home/home-tabs";

const LABEL: Readonly<Record<DirectoryTab, string>> = {
  people: "People",
  channels: "Channels",
  groups: "User groups",
  external: "External",
};

const ICONS: Record<DirectoryTab, Icon> = {
  people: UsersIcon,
  channels: HashIcon,
  groups: UsersThreeIcon,
  external: GlobeIcon,
};

export function DirectoryTabs({
  active,
  counts,
}: {
  readonly active: DirectoryTab;
  readonly counts: Readonly<Record<DirectoryTab, number | null>>;
}) {
  return (
    <HeaderBar
      className="no-scrollbar overflow-x-auto overflow-y-hidden"
      size="sm"
    >
      <span className="flex gap-4.5 self-stretch">
        <HomeTabs label="Directory">
          {DIRECTORY_TABS.map((tab) => (
            <HomeTab
              active={tab === active}
              count={counts[tab]}
              icon={ICONS[tab]}
              key={tab}
              link={<ChatLink to={{ kind: "directory", tab }} />}
            >
              {LABEL[tab]}
            </HomeTab>
          ))}
        </HomeTabs>
        <InvitationsLink />
      </span>
    </HeaderBar>
  );
}
