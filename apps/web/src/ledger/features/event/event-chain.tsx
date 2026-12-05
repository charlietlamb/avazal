import { Suspense } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { chainKeyOf } from "@/ledger/features/chains/chain-key-of";
import { EventChainList } from "@/ledger/features/event/event-chain-list";

export function EventChain({ event }: { readonly event: EventView }) {
  const chainId = chainKeyOf(event);
  return chainId ? (
    <Suspense>
      <EventChainList chainId={chainId} eventId={event.id} />
    </Suspense>
  ) : null;
}
