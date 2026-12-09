import { GroupHeader } from "@/ledger/components/group-header/group-header";
import { InboxRow } from "@/ledger/features/inbox/inbox-row";
import type { InboxListGroup } from "@/ledger/features/inbox/use-inbox-list";

const TITLE = { needsYou: "Needs you", waiting: "Waiting" } as const;

export function InboxGroup({
  group,
  open,
}: {
  readonly group: InboxListGroup;
  readonly open: string | undefined;
}) {
  return (
    <section className="mx-[calc(var(--panel-inset)-var(--inbox-row-padding))] flex shrink-0 flex-col [--inbox-row-padding:--spacing(2)] first-of-type:mt-1.5 last-of-type:mb-2">
      <GroupHeader
        className="h-6 px-(--inbox-row-padding)"
        count={group.views.length}
        title={TITLE[group.group]}
      />
      {group.views.map((view) => (
        <InboxRow
          key={view.item.ask}
          selected={view.item.ask === open}
          view={view}
        />
      ))}
    </section>
  );
}
