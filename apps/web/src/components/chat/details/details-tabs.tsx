import { Tabs } from "@avazal/ui/components/tabs";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type DetailsTab, detailsSearch } from "@/chat/chat-view";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";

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
      {label}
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
      className="h-8 shrink-0 border-border border-b px-5"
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
      <LinkOutNote className="h-8 text-ink-faint">Agents and apps</LinkOutNote>
      <LinkOutNote className="h-8 text-ink-faint">Automations</LinkOutNote>
      <DetailsTabLink
        active={tab === "settings"}
        label="Settings"
        tab="settings"
      />
    </Tabs>
  );
}
