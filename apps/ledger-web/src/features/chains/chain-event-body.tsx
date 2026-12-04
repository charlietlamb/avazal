import type { EventView } from "@/api/contract/event";
import { ChainPrCard } from "@/features/chains/chain-pr-card";
import { ChainQuote } from "@/features/chains/chain-quote";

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
