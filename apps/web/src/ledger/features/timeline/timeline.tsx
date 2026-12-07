import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { withoutMergeCommits } from "@/ledger/features/timeline/pull-request-history";
import { TimelineLine } from "@/ledger/features/timeline/timeline-line";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";

export function Timeline({
  events,
  state,
}: {
  readonly events: readonly EventView[];
  readonly state?: ChainState;
}) {
  const shown = withoutMergeCommits(events);
  return (
    <ol className="mt-4.5 flex flex-col">
      {shown.map((event, index) => {
        const last = index === shown.length - 1;
        return (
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
      })}
    </ol>
  );
}
