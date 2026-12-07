import type { EventView } from "@/ledger/api/contract/event";
import { ActivityRow } from "@/ledger/features/people/activity-row";
import { ActivityRun } from "@/ledger/features/people/activity-run";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";

export function ActivityDay({
  label,
  entries,
  onExpand,
}: {
  readonly label: string;
  readonly entries: readonly TimelineEntry[];
  readonly onExpand: (run: readonly EventView[]) => void;
}) {
  return (
    <section className="not-first:mt-2 flex flex-col">
      <h2 className="flex h-9 shrink-0 items-center px-2 font-medium text-ink-muted text-xs/4">
        {label}
      </h2>
      {entries.map((entry) => {
        if (entry.kind === "event") {
          return <ActivityRow event={entry.event} key={entry.event.id} />;
        }
        const [first, ...rest] = entry.events;
        return (
          first && (
            <ActivityRun
              events={[first, ...rest]}
              key={`run:${first.id}`}
              onExpand={() => onExpand(entry.events)}
            />
          )
        );
      })}
    </section>
  );
}
