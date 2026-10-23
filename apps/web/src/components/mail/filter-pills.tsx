import type { InboxPage } from "@avazal/schema/mail";
import type { InboxTab } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { LabelDot } from "@/components/mail/label-dot";
import { MailLink } from "@/components/mail/mail-link";
import { TabDot } from "@/components/mail/tab-dot";
import type { MailTarget } from "@/mail/mail-navigation";
import { isLabelView, isTabView, type MailView } from "@/mail/mail-view";
import { TAB_ORDER, TABS } from "@/mail/tabs";

function Pill({
  active,
  count,
  go,
  label,
  marker,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly go: MailTarget;
  readonly label: string;
  readonly marker: ReactNode;
}) {
  return (
    <MailLink
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-6.5 items-center gap-1.5 rounded-md bg-tab px-2.5 font-medium text-xs leading-4 outline-none transition-surface hover:bg-alpha-8 focus-visible:ring-2 focus-visible:ring-ring/30",
        active &&
          "bg-tab-active shadow-panel ring-1 ring-tab-edge ring-inset hover:bg-tab-active"
      )}
      data-design="pill"
      go={go}
    >
      {marker}
      <span className={active ? "text-ink" : "text-ink-muted"}>{label}</span>
      <span className={active ? "text-ink-faint" : "text-ink-subtle"}>
        {count}
      </span>
    </MailLink>
  );
}

const sum = (counts: InboxPage["counts"]) =>
  TAB_ORDER.reduce((total, tab) => total + counts[tab], 0);

const isTab = (view: MailView, tab: InboxTab) =>
  isTabView(view) && view.tab === tab;

export function FilterPills({
  page,
  view,
}: {
  readonly page: InboxPage | null;
  readonly view: MailView;
}) {
  const counts = page?.counts;
  return (
    <nav
      aria-label="Filters"
      className={cn(
        "mx-1.5 flex h-10 shrink-0 items-center gap-1.5 px-1.5",
        counts === undefined && "invisible"
      )}
      data-design="pills"
    >
      <Pill
        active={isTab(view, "all")}
        count={counts ? sum(counts) : 0}
        go={{ tab: "all" }}
        label="All"
        marker={null}
      />
      {TAB_ORDER.map((tab) => (
        <Pill
          active={isTab(view, tab)}
          count={counts?.[tab] ?? 0}
          go={{ tab }}
          key={tab}
          label={TABS[tab].label}
          marker={<TabDot tab={tab} />}
        />
      ))}
      {page?.labels.map((label) => (
        <Pill
          active={isLabelView(view) && view.label === label.id}
          count={page.labelCounts[label.id] ?? 0}
          go={{ label: label.id }}
          key={label.id}
          label={label.name}
          marker={<LabelDot color={label.color} />}
        />
      ))}
    </nav>
  );
}
