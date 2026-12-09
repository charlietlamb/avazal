import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import { useExpandRun } from "@/ledger/features/event/use-expand-run";
import {
  ACTIVITY_ROW,
  ActivityLine,
} from "@/ledger/features/people/activity-line";
import { RunCount } from "@/ledger/features/timeline/run-count";

export function ActivityRun({
  events,
  onExpand,
}: {
  readonly events: readonly [EventView, ...EventView[]];
  readonly onExpand: () => void;
}) {
  const row = useEventRow(events.map(({ id }) => id));
  const expand = useExpandRun(events[0], onExpand);
  return (
    <button
      aria-expanded={false}
      className={cn(ACTIVITY_ROW, row.className)}
      onClick={expand}
      ref={row.ref}
      type="button"
    >
      <ActivityLine event={events[0]}>
        <RunCount count={events.length} />
      </ActivityLine>
    </button>
  );
}
