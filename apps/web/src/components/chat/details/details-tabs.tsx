import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { LightningIcon } from "@phosphor-icons/react";
import { useOperation } from "@/chat/data/use-operation";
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
  const automations = useOperation("channelAutomations")._tag === "Available";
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
      <DetailsTabLink
        active={tab === "apps"}
        label="Agents and apps"
        tab="apps"
      />
      {automations ? (
        <DetailsTabLink
          active={tab === "automations"}
          label="Automations"
          tab="automations"
        />
      ) : (
        <LinkOutNote className="h-8 gap-1.5 text-ink-faint">
          <LightningIcon aria-hidden="true" className="size-3.5!" />
          Automations
        </LinkOutNote>
      )}
    </Tabs>
  );
}
