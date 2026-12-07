import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import {
  eventSource,
  timelinePerson,
} from "@/ledger/features/timeline/timeline-event-actor";

export function TimelineActor({ event }: { readonly event: EventView }) {
  const person = timelinePerson(event);
  return (
    <>
      <SourceIcon kind={eventSource(event)} size={14} />
      {person ? (
        <PersonAvatar className="ml-0.75" person={person} size={18} />
      ) : (
        <span className="ml-0.75 size-4.5 shrink-0" />
      )}
    </>
  );
}
