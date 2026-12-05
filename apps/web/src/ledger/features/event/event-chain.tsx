import { Suspense } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { showsSampleData } from "@/ledger/api/ledger";
import { chainKeyOf } from "@/ledger/features/chains/chain-key-of";
import { EventChainList } from "@/ledger/features/event/event-chain-list";

export function EventChain({ event }: { readonly event: EventView }) {
  const chainId = showsSampleData ? chainKeyOf(event) : undefined;
  return chainId ? (
    <Suspense>
      <EventChainList chainId={chainId} eventId={event.id} />
    </Suspense>
  ) : null;
}
