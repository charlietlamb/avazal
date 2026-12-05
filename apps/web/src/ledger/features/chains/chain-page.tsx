import { useSuspenseQuery } from "@tanstack/react-query";
import { Panel } from "@/ledger/components/panel/panel";
import { PanelCrumbHeader } from "@/ledger/components/panel/panel-crumb-header";
import { ChainHeading } from "@/ledger/features/chains/chain-heading";
import { ChainSidebar } from "@/ledger/features/chains/chain-sidebar";
import { ChainTimeline } from "@/ledger/features/chains/chain-timeline";
import { chainOptions } from "@/ledger/queries/chain-queries";

export function ChainPage({ chainId }: { readonly chainId: string }) {
  const { data: chain } = useSuspenseQuery(chainOptions(chainId));
  return (
    <Panel>
      <PanelCrumbHeader parent="Chains" to="/chains">
        {chain.key}
      </PanelCrumbHeader>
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
