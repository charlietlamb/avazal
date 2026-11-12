import type { InboxTab } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import { FilterPill } from "@/components/mail/labels/filter-pill";
import { LabelDot } from "@/components/mail/labels/label-dot";
import { TabDot } from "@/components/mail/tabs/tab-dot";
import { TAB_ORDER, TABS } from "@/mail/inbox/tabs";
import { isLabelView, isTabView, type MailView } from "@/mail/state/mail-view";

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
        "no-scrollbar mx-1.5 h-10 shrink-0 overflow-x-auto overflow-y-hidden px-1.5",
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
