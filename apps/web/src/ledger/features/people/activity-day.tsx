import type { EventView } from "@/ledger/api/contract/event";
import { ActivityRow } from "@/ledger/features/people/activity-row";

export function ActivityDay({
  label,
  events,
}: {
  readonly label: string;
  readonly events: readonly EventView[];
}) {
  return (
    <section className="not-first:mt-2 flex flex-col">
      <h2 className="flex h-9 shrink-0 items-center gap-3 px-2 font-medium text-ink-muted text-xs/4">
        {label}
      </h2>
      {events.map((event) => (
        <ActivityRow event={event} key={event.id} />
      ))}
    </section>
  );
}
