import { Link } from "@tanstack/react-router";
import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { ChainActor } from "@/ledger/features/chains/chain-actor";
import { eventActorName } from "@/ledger/features/chains/chain-event-actor";
import { chainEventPhrase } from "@/ledger/features/chains/chain-event-phrase";
import { ChainEventTime } from "@/ledger/features/chains/chain-event-time";
import { ChainPhrase } from "@/ledger/features/chains/chain-phrase";

export function ChainEventLine({
  event,
  chain,
}: {
  readonly event: EventView;
  readonly chain: Chain;
}) {
  const name = eventActorName(event);
  const segments = chainEventPhrase(event, chain);
  return (
    <li>
      <Link
        className="-mx-2 flex h-9 items-center gap-3 rounded-md px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        search={{ open: event.id }}
        to="/"
      >
        <ChainActor event={event} />
        <span
          className="min-w-0 grow basis-0 truncate text-sm/5"
          title={[name, ...segments.map(({ text }) => text)].join(" ")}
        >
          <span className="inline-block max-w-40 truncate align-bottom font-medium text-ink max-sm:max-w-24">
            {name}
          </span>
          <ChainPhrase segments={segments} />
        </span>
        <ChainEventTime at={event.occurredAt} />
      </Link>
    </li>
  );
}
