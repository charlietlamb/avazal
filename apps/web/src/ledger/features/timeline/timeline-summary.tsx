import type { EventView } from "@/ledger/api/contract/event";
import type { PhraseSegment } from "@/ledger/features/timeline/phrase-segment";
import { TimelineActor } from "@/ledger/features/timeline/timeline-actor";
import { eventActorName } from "@/ledger/features/timeline/timeline-event-actor";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { TimelinePhrase } from "@/ledger/features/timeline/timeline-phrase";

export function TimelineSummary({
  event,
  events,
  segments = eventPhrase(event, events),
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
  readonly segments?: readonly PhraseSegment[];
}) {
  const name = eventActorName(event);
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
