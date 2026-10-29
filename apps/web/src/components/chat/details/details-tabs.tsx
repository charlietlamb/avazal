import { Tabs } from "@avazal/ui/components/tabs";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  GearIcon,
  type Icon,
  InfoIcon,
  LightningIcon,
  RobotIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { type DetailsTab, detailsSearch } from "@/chat/chat-view";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";

const TAB_ICONS: Record<DetailsTab, Icon> = {
  about: InfoIcon,
  members: UsersIcon,
  settings: GearIcon,
};

function DetailsTabLink({
  active,
  count,
  label,
  tab,
}: {
  readonly active: boolean;
  readonly count?: number | null;
  readonly label: string;
  readonly tab: DetailsTab;
}) {
  const TabIcon = TAB_ICONS[tab];
  return (
    <Tabs.Tab
      active={active}
      className={cn(
        "shrink-0",
        FOCUS_RING,
        !active && "hover:text-ink-secondary focus-visible:text-ink-faint"
      )}
      render={<Link replace search={detailsSearch(tab)} to="." />}
    >
      <TabIcon aria-hidden="true" weight="regular" />
      <Tabs.Label>{label}</Tabs.Label>
      {count === undefined || count === null ? null : (
        <Tabs.Count>{count}</Tabs.Count>
      )}
    </Tabs.Tab>
  );
}

export function DetailsTabs({
  memberCount,
  tab,
}: {
  readonly memberCount: number | null;
  readonly tab: DetailsTab;
}) {
  return (
    <Tabs
      aria-label="Conversation details"
      className="no-scrollbar h-8 shrink-0 overflow-x-auto border-border border-b px-5"
      size="sm"
      variant="underline"
    >
      <DetailsTabLink active={tab === "about"} label="About" tab="about" />
      <DetailsTabLink
        active={tab === "members"}
        count={memberCount}
        label="Members"
        tab="members"
      />
      <DetailsTabLink
        active={tab === "settings"}
        label="Settings"
        tab="settings"
      />
      <LinkOutNote className="h-8 gap-1.5 text-ink-faint">
        <RobotIcon aria-hidden="true" className="size-3.5!" />
        Agents and apps
      </LinkOutNote>
      <LinkOutNote className="h-8 gap-1.5 text-ink-faint">
        <LightningIcon aria-hidden="true" className="size-3.5!" />
        Automations
      </LinkOutNote>
    </Tabs>
  );
}
