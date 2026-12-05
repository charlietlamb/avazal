import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { eventActorName } from "@/ledger/features/chains/chain-event-actor";
import { chainEventPhrase } from "@/ledger/features/chains/chain-event-phrase";
import { ChainPhrase } from "@/ledger/features/chains/chain-phrase";
import { dayAndTime } from "@/ledger/lib/format-time";

export function EventByline({ event }: { readonly event: EventView }) {
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {event.person ? <PersonAvatar person={event.person} size={18} /> : null}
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
