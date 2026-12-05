import type { Chain } from "@/ledger/api/contract/chain";
import { ChainEventLine } from "@/ledger/features/chains/chain-event-line";

export function ChainTimeline({ chain }: { readonly chain: Chain }) {
  return (
    <ol className="relative mt-4.5 flex flex-col before:absolute before:inset-y-4.5 before:left-2 before:w-px before:bg-border">
      {chain.items.map((event) => (
        <ChainEventLine chain={chain} event={event} key={event.id} />
      ))}
    </ol>
  );
}
