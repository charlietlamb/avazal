import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { eventSource } from "@/ledger/features/chains/chain-event-actor";
import { eventPerson } from "@/ledger/features/log/event-person";

export function ChainActor({ event }: { readonly event: EventView }) {
  const person = eventPerson(event);
  const source = eventSource(event);
  if (!person) {
    return (
      <span className="relative flex size-4.5 shrink-0 items-center justify-center rounded-[5px] bg-panel">
        <SourceIcon kind={source} size={14} />
      </span>
    );
  }
  return (
    <span className="relative size-4.5 shrink-0">
      <PersonAvatar person={person} size={18} />
      <span className="absolute -right-1 -bottom-1 flex size-3 items-center justify-center rounded-full bg-panel">
        <SourceIcon kind={source} size={8} />
      </span>
    </span>
  );
}
