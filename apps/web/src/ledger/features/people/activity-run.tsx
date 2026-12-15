import type { EventView } from "@/ledger/api/contract/event";
import { EventRowButton } from "@/ledger/features/event/event-row-button";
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
  const expand = useExpandRun(events[0], onExpand);
  return (
    <EventRowButton
      aria-expanded={false}
      className={ACTIVITY_ROW}
      ids={events.map(({ id }) => id)}
      onClick={expand}
    >
      <ActivityLine event={events[0]}>
        <RunCount count={events.length} />
      </ActivityLine>
    </EventRowButton>
  );
}
