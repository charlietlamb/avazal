import type { EventView } from "@/ledger/api/contract/event";
import { ChainPrCard } from "@/ledger/features/chains/chain-pr-card";
import { ChainQuote } from "@/ledger/features/chains/chain-quote";

export function ChainEventBody({ event }: { readonly event: EventView }) {
  const { additions, deletions } = event.data ?? {};
  if (event.text) {
    return <ChainQuote text={event.text} />;
  }
  if (typeof additions === "number" && typeof deletions === "number") {
    return (
      <ChainPrCard
        additions={additions}
        deletions={deletions}
        title={event.title}
      />
    );
  }
  return null;
}
