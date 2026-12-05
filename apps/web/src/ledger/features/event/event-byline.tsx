import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { eventActorName } from "@/ledger/features/chains/chain-event-actor";
import { chainEventPhrase } from "@/ledger/features/chains/chain-event-phrase";
import { ChainPhrase } from "@/ledger/features/chains/chain-phrase";
import { eventPerson } from "@/ledger/features/log/event-person";
import { dayAndTime } from "@/ledger/lib/format-time";

export function EventByline({ event }: { readonly event: EventView }) {
  const person = eventPerson(event);
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {person ? <PersonAvatar person={person} size={18} /> : null}
      <div className="font-medium text-ink text-label/4.5">
        {eventActorName(event)}
      </div>
      <ChainPhrase segments={chainEventPhrase(event)} size="label" />
      <time
        className="text-ink-faint text-label/4.5"
        dateTime={event.occurredAt}
      >{`· ${dayAndTime(event.occurredAt)}`}</time>
    </div>
  );
}
