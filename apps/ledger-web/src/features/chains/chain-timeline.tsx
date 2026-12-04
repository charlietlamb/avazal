import type { Chain } from "@/api/contract/chain";
import type { RailPosition } from "@/features/chains/chain-rail";
import { ChainTimelineItem } from "@/features/chains/chain-timeline-item";

const positionOf = (index: number, count: number): RailPosition => {
  if (index === 0) {
    return "first";
  }
  return index === count - 1 ? "last" : "middle";
};

export function ChainTimeline({ chain }: { readonly chain: Chain }) {
  return (
    <div className="flex flex-col pt-4.5">
      {chain.items.map((event, index) => (
        <ChainTimelineItem
          chain={chain}
          event={event}
          key={event.id}
          position={positionOf(index, chain.items.length)}
        />
      ))}
    </div>
  );
}
