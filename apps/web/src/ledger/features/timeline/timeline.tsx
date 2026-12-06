import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { TimelineLine } from "@/ledger/features/timeline/timeline-line";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";

export function Timeline({
  events,
  state,
}: {
  readonly events: readonly EventView[];
  readonly state?: ChainState;
}) {
  return (
    <ol className="mt-4.5 flex flex-col">
      {events.map((event, index) => {
        const last = index === events.length - 1;
        return (
          <TimelineLine
            event={event}
            events={events}
            first={index === 0}
            key={event.id}
            last={last}
            stamp={timelineStamp(event.occurredAt)}
            state={state}
            terminal={last ? state : undefined}
          />
        );
      })}
    </ol>
  );
}
