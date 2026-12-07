import type { EventView } from "@/ledger/api/contract/event";
import {
  ACTIVITY_ROW,
  ActivityLine,
} from "@/ledger/features/people/activity-line";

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
        <span className="shrink-0 rounded-sm bg-alpha-4 px-1.5 font-medium text-ink-muted text-xs/5 tabular-nums">
          {`${events.length}×`}
        </span>
      </ActivityLine>
    </button>
  );
}
