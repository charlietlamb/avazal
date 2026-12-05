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
      <Panel.Split>
        <Panel.Main>
          <ChainHeading chain={chain} />
          <ChainTimeline chain={chain} />
        </Panel.Main>
        <ChainSidebar chain={chain} />
      </Panel.Split>
    </Panel>
  );
}
