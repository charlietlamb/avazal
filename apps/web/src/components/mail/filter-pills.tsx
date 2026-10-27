import type { InboxPage } from "@avazal/schema/mail";
import type { InboxTab } from "@avazal/schema/mail-ai";
import { Tabs } from "@avazal/ui/components/tabs";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { LabelDot } from "@/components/mail/label-dot";
import { MailLink } from "@/components/mail/mail-link";
import { TabDot } from "@/components/mail/tab-dot";
import type { MailTarget } from "@/mail/mail-navigation";
import { isLabelView, isTabView, type MailView } from "@/mail/mail-view";
import { TAB_ORDER, TABS } from "@/mail/tabs";

function FilterPill({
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
    <Tabs.Tab active={active} data-design="pill" render={<MailLink go={go} />}>
      {marker}
      <Tabs.Label>{label}</Tabs.Label>
      <Tabs.Count>{count}</Tabs.Count>
    </Tabs.Tab>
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
    <Tabs
      aria-label="Filters"
      className={cn(
        "mx-1.5 h-10 shrink-0 px-1.5",
        counts === undefined && "invisible"
      )}
      data-design="pills"
      size="sm"
      variant="pill"
    >
      <FilterPill
        active={isTab(view, "all")}
        count={counts ? sum(counts) : 0}
        go={{ tab: "all" }}
        label="All"
        marker={null}
      />
      {TAB_ORDER.map((tab) => (
        <FilterPill
          active={isTab(view, tab)}
          count={counts?.[tab] ?? 0}
          go={{ tab }}
          key={tab}
          label={TABS[tab].label}
          marker={<TabDot tab={tab} />}
        />
      ))}
      {page?.labels.map((label) => (
        <FilterPill
          active={isLabelView(view) && view.label === label.id}
          count={page.labelCounts[label.id] ?? 0}
          go={{ label: label.id }}
          key={label.id}
          label={label.name}
          marker={<LabelDot color={label.color} />}
        />
      ))}
    </Tabs>
  );
}
