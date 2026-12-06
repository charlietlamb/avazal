import type { Chain } from "@/ledger/api/contract/chain";
import { ChainEventLine } from "@/ledger/features/chains/chain-event-line";

export function ChainTimeline({ chain }: { readonly chain: Chain }) {
  return (
    <ol className="mt-4.5 flex flex-col">
      {chain.items.map((event, index) => (
        <ChainEventLine
          chain={chain}
          event={event}
          first={index === 0}
          key={event.id}
          last={index === chain.items.length - 1}
        />
      ))}
    </ol>
  );
}
