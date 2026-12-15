import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { EventRowButton } from "@/ledger/features/event/event-row-button";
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
  return (
    <TimelineStep event={event} first={first} last={last} terminal={terminal}>
      <EventRowButton className={TIMELINE_ROW} ids={[event.id]}>
        <TimelineSummary event={event} events={events} />
      </EventRowButton>
      <TimelineEventDetail event={event} events={events} />
    </TimelineStep>
  );
}
