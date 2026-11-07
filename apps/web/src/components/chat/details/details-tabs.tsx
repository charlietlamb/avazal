import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { LightningIcon, RobotIcon } from "@phosphor-icons/react";
import type { DetailsTab } from "@/chat/view/chat-view";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { DetailsTabLink } from "@/components/chat/details/details-tab-link";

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
