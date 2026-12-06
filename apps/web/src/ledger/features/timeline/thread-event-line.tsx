import type { EventView } from "@/ledger/api/contract/event";
import { ThreadLineHeader } from "@/ledger/features/timeline/thread-line-header";
import { ThreadMarker } from "@/ledger/features/timeline/thread-marker";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { TimelinePhrase } from "@/ledger/features/timeline/timeline-phrase";

export function ThreadEventLine({
  event,
  events,
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  return (
    <li className="relative flex min-h-8.5 items-center gap-3.5">
      <ThreadMarker event={event} />
      <div className="min-w-0 grow basis-0">
        <ThreadLineHeader event={event}>
          <TimelinePhrase segments={eventPhrase(event, events)} size="label" />
        </ThreadLineHeader>
      </div>
    </li>
  );
}
