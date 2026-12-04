import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import {
  eventActorName,
  eventSource,
} from "@/ledger/features/chains/chain-event-actor";
import {
  chainEventPhrase,
  type PhraseTone,
} from "@/ledger/features/chains/chain-event-phrase";

const TONE: Readonly<Record<PhraseTone, string>> = {
  muted: "text-ink-muted text-sm/5",
  ink: "text-ink text-sm/5",
  mono: "font-mono text-ink text-label/5",
};

export function ChainEventLine({
  event,
  chain,
}: {
  readonly event: EventView;
  readonly chain: Chain;
}) {
  const link = chain.refs.find((ref) => ref.from === event.id);
  return (
    <Link
      className="flex h-6 shrink-0 items-center gap-1.75 self-start rounded-[5px] outline-none"
      search={{ open: event.id }}
      title={link ? `Linked ${link.basis} by ${link.rel}` : undefined}
      to="/"
    >
      <SourceIcon kind={eventSource(event)} size={14} />
      <div className="ml-0.75 size-4.5 shrink-0">
        {event.person && <PersonAvatar person={event.person} size={18} />}
      </div>
      <div className="font-medium text-ink text-sm/5">
        {eventActorName(event)}
      </div>
      {chainEventPhrase(event, chain).map((segment) => (
        <div className={cn(TONE[segment.tone])} key={segment.text}>
          {segment.text}
        </div>
      ))}
    </Link>
  );
}
