import { Suspense, use } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { showsSampleData } from "@/ledger/api/ledger";
import { chainKeyOf } from "@/ledger/features/chains/chain-key-of";
import { EventChainList } from "@/ledger/features/event/event-chain-list";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";

const sampleChainOf = (event: EventView) =>
  showsSampleData ? chainKeyOf(event) : undefined;

export function EventChain({
  event,
  listed,
}: {
  readonly event: EventView;
  readonly listed?: EventView;
}) {
  const here = use(EventPaneContext)?.chainId;
  const chainId = event.chain?.id ?? listed?.chain?.id ?? sampleChainOf(event);
  return chainId && chainId !== here ? (
    <Suspense>
      <EventChainList chainId={chainId} eventId={event.id} />
    </Suspense>
  ) : null;
}
