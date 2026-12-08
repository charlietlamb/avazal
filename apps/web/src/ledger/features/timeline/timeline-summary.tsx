import type { EventView } from "@/ledger/api/contract/event";
import { ActorAvatar } from "@/ledger/components/person-avatar/actor-avatar";
import type { PhraseSegment } from "@/ledger/features/timeline/phrase-segment";
import {
  eventActorName,
  eventSource,
  timelinePerson,
} from "@/ledger/features/timeline/timeline-event-actor";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { TimelinePhrase } from "@/ledger/features/timeline/timeline-phrase";
import { TIMELINE_NAME } from "@/ledger/features/timeline/timeline-step";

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
      <ActorAvatar kind={eventSource(event)} person={timelinePerson(event)} />
      <span
        className="min-w-0 truncate text-sm/5"
        title={[name, ...segments.map(({ text }) => text)].join(" ")}
      >
        <span className={TIMELINE_NAME}>{name}</span>
        <TimelinePhrase segments={segments} />
      </span>
    </>
  );
}
