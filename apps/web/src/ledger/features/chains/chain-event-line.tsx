import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { ChainActor } from "@/ledger/features/chains/chain-actor";
import { eventActorName } from "@/ledger/features/chains/chain-event-actor";
import { ChainEventDetail } from "@/ledger/features/chains/chain-event-detail";
import { chainEventPhrase } from "@/ledger/features/chains/chain-event-phrase";
import { ChainPhrase } from "@/ledger/features/chains/chain-phrase";
import { ChainRail } from "@/ledger/features/chains/chain-rail";
import { timelineStamp } from "@/ledger/features/chains/chain-time";
import { dayAndTime } from "@/ledger/lib/format-time";

export function ChainEventLine({
  event,
  chain,
  first,
  last,
}: {
  readonly event: EventView;
  readonly chain: Chain;
  readonly first: boolean;
  readonly last: boolean;
}) {
  const name = eventActorName(event);
  const segments = chainEventPhrase(event, chain);
  return (
    <li className="flex">
      <time
        className={cn(
          "w-21 shrink-0 pt-2.5 font-mono text-xs/4 max-sm:hidden",
          last ? "text-ink-muted" : "text-ink-faint"
        )}
        dateTime={event.occurredAt}
        title={dayAndTime(event.occurredAt)}
      >
        {timelineStamp(event.occurredAt)}
      </time>
      <ChainRail
        first={first}
        last={last}
        state={last ? chain.state : undefined}
      />
      <div className="flex min-w-0 grow basis-0 flex-col pt-1.5 pb-4 pl-3.5">
        <Link
          className="-mx-1.5 flex h-6 min-w-0 items-center gap-1.75 rounded-md px-1.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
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
        </Link>
        <ChainEventDetail event={event} state={chain.state} />
      </div>
    </li>
  );
}
