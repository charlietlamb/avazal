import { useSuspenseQuery } from "@tanstack/react-query";
import { Panel } from "@/components/panel/panel";
import { ChainHeader } from "@/features/chains/chain-header";
import { ChainHeading } from "@/features/chains/chain-heading";
import { ChainSidebar } from "@/features/chains/chain-sidebar";
import { ChainTimeline } from "@/features/chains/chain-timeline";
import { chainOptions } from "@/queries/chain-queries";

export function ChainPage({ chainId }: { readonly chainId: string }) {
  const { data: chain } = useSuspenseQuery(chainOptions(chainId));
  return (
    <Panel>
      <ChainHeader chainKey={chain.key} />
      <div className="flex min-h-0 grow basis-0">
        <div className="flex min-w-0 grow basis-0 flex-col overflow-y-auto px-14 pt-9">
          <ChainHeading chain={chain} />
          <ChainTimeline chain={chain} />
        </div>
        <ChainSidebar chain={chain} />
      </div>
    </Panel>
  );
}
