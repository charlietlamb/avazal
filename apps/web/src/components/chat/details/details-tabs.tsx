import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type DetailsTab, detailsSearch } from "@/chat/chat-view";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { TabCount } from "@/components/chat/tab-count";

const TAB =
  "flex h-8 shrink-0 items-center gap-1.25 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/30";

function TabLink({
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
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        TAB,
        active
          ? "text-ink shadow-underline"
          : "text-ink-faint hover:text-ink-secondary"
      )}
      replace
      search={detailsSearch(tab)}
      to="."
    >
      {label}
      {count === undefined || count === null ? null : (
        <TabCount>{count}</TabCount>
      )}
    </Link>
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
    <nav className="flex h-8 shrink-0 gap-4.5 border-border border-b px-5">
      <TabLink active={tab === "about"} label="About" tab="about" />
      <TabLink
        active={tab === "members"}
        count={memberCount}
        label="Members"
        tab="members"
      />
      <LinkOutNote className="h-8 text-ink-faint">Agents and apps</LinkOutNote>
      <LinkOutNote className="h-8 text-ink-faint">Automations</LinkOutNote>
      <TabLink active={tab === "settings"} label="Settings" tab="settings" />
    </nav>
  );
}
