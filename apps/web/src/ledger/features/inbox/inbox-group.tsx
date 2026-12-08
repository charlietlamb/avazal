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
    <section className="group/section flex flex-col gap-0.5">
      <GroupHeader
        className="mt-2 group-first/section:mt-0"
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
