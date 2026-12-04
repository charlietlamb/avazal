import { cn } from "@avazal/ui/lib/utils";
import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { ChainEventBody } from "@/ledger/features/chains/chain-event-body";
import { ChainEventLine } from "@/ledger/features/chains/chain-event-line";
import {
  ChainRail,
  type RailPosition,
} from "@/ledger/features/chains/chain-rail";
import { timelineStamp } from "@/ledger/features/chains/chain-time";

export function ChainTimelineItem({
  event,
  chain,
  position,
}: {
  readonly event: EventView;
  readonly chain: Chain;
  readonly position: RailPosition;
}) {
  return (
    <div className="flex">
      <div
        className={cn(
          "w-21 shrink-0 pt-2.5 font-mono text-xs/4",
          position === "last" ? "text-ink-muted" : "text-ink-faint"
        )}
      >
        {timelineStamp(event.occurredAt)}
      </div>
      <ChainRail position={position} />
      <div className="flex min-w-0 grow basis-0 flex-col pt-1.5 pb-4 pl-3.5">
        <ChainEventLine chain={chain} event={event} />
        <ChainEventBody event={event} />
      </div>
    </div>
  );
}
