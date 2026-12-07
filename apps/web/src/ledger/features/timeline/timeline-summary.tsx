import type { EventView } from "@/ledger/api/contract/event";
import { TimelineActor } from "@/ledger/features/timeline/timeline-actor";
import { eventActorName } from "@/ledger/features/timeline/timeline-event-actor";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { TimelinePhrase } from "@/ledger/features/timeline/timeline-phrase";

export function TimelineSummary({
  event,
  events,
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  const name = eventActorName(event);
  const segments = eventPhrase(event, events);
  return (
    <>
      <TimelineActor event={event} />
      <span
        className="min-w-0 truncate text-sm/5"
        title={[name, ...segments.map(({ text }) => text)].join(" ")}
      >
        <span className="inline-block max-w-40 truncate align-bottom font-medium text-ink max-sm:max-w-24">
          {name}
        </span>
        <TimelinePhrase segments={segments} />
      </span>
    </>
  );
}
