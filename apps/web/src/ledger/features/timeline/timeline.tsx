import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { withoutMergeCommits } from "@/ledger/features/timeline/pull-request-history";
import { TimelineLine } from "@/ledger/features/timeline/timeline-line";
import { TimelineOmitted } from "@/ledger/features/timeline/timeline-omitted";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";

export function Timeline({
  events,
  omitted = 0,
  state,
}: {
  readonly events: readonly EventView[];
  readonly omitted?: number;
  readonly state?: ChainState;
}) {
  const shown = withoutMergeCommits(events);
  return (
    <ol className="mt-4.5 flex flex-col">
      {shown.map((event, index) => {
        const last = index === shown.length - 1;
        const line = (
          <TimelineLine
            event={event}
            events={shown}
            first={index === 0}
            key={event.id}
            last={last}
            stamp={timelineStamp(event.occurredAt)}
            terminal={last ? state : undefined}
          />
        );
        return index === 0 && omitted > 0 && !last
          ? [line, <TimelineOmitted count={omitted} key="omitted" />]
          : line;
      })}
    </ol>
  );
}
