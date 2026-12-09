import { ClearedInboxRow, InboxRow } from "@/ledger/features/inbox/inbox-row";
import type { InboxTierGroup } from "@/ledger/features/inbox/inbox-tier";
import { InboxTierHeader } from "@/ledger/features/inbox/inbox-tier-header";

export function InboxGroup({
  group,
  open,
  expanded = true,
  onToggle,
}: {
  readonly group: InboxTierGroup;
  readonly open: string | undefined;
  readonly expanded?: boolean;
  readonly onToggle?: () => void;
}) {
  return (
    <section className="group/tier mx-[calc(var(--panel-inset)-var(--inbox-row-padding))] flex shrink-0 flex-col [--inbox-row-padding:--spacing(3)] last-of-type:mb-2">
      <InboxTierHeader
        expanded={expanded}
        onToggle={onToggle}
        tier={group.tier}
      />
      {expanded
        ? group.views.map((view) =>
            group.tier === "cleared" ? (
              <ClearedInboxRow
                key={view.item.ask}
                selected={view.item.ask === open}
                view={view}
              />
            ) : (
              <InboxRow
                key={view.item.ask}
                selected={view.item.ask === open}
                view={view}
              />
            )
          )
        : null}
    </section>
  );
}
