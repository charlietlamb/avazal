import type { EventView } from "@/ledger/api/contract/event";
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
  return (
    <button
      aria-expanded={false}
      className={ACTIVITY_ROW}
      onClick={onExpand}
      type="button"
    >
      <ActivityLine event={events[0]}>
        <RunCount count={events.length} />
      </ActivityLine>
    </button>
  );
}
