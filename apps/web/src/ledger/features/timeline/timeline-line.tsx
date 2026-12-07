import { cn } from "@avazal/ui/lib/utils";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import { TimelineEventDetail } from "@/ledger/features/timeline/timeline-event-detail";
import {
  TIMELINE_ROW,
  TimelineStep,
} from "@/ledger/features/timeline/timeline-step";
import { TimelineSummary } from "@/ledger/features/timeline/timeline-summary";

export function TimelineLine({
  event,
  events,
  first,
  last,
  terminal,
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
  readonly first: boolean;
  readonly last: boolean;
  readonly terminal?: ChainState;
}) {
  const row = useEventRow([event.id]);
  return (
    <TimelineStep event={event} first={first} last={last} terminal={terminal}>
      <button
        aria-current={row.selected || undefined}
        className={cn(TIMELINE_ROW, row.className)}
        onClick={row.toggle}
        ref={row.ref}
        type="button"
      >
        <TimelineSummary event={event} events={events} />
      </button>
      <TimelineEventDetail event={event} events={events} />
    </TimelineStep>
  );
}
