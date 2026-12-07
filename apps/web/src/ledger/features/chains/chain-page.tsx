import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";
import { showsSampleData } from "@/ledger/api/ledger";
import { Panel } from "@/ledger/components/panel/panel";
import { PanelCrumbHeader } from "@/ledger/components/panel/panel-crumb-header";
import { AutoJoins } from "@/ledger/features/chains/auto-joins";
import { ChainHeading } from "@/ledger/features/chains/chain-heading";
import { ChainSidebar } from "@/ledger/features/chains/chain-sidebar";
import { SuggestedLinks } from "@/ledger/features/suggestions/suggested-links";
import { Timeline } from "@/ledger/features/timeline/timeline";
import { chainOptions } from "@/ledger/queries/chain-queries";
import { chainSuggestionsOptions } from "@/ledger/queries/suggestion-queries";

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
          <Timeline
            events={chain.items}
            omitted={chain.omitted}
            state={chain.state}
          />
          {showsSampleData ? null : (
            <div className="flex flex-col gap-5 pt-5 pb-9 sm:ml-28 sm:max-w-140">
              <AutoJoins chain={chain} />
              <Suspense>
                <SuggestedLinks query={chainSuggestionsOptions(chain.id)} />
              </Suspense>
            </div>
          )}
        </Panel.Main>
        <ChainSidebar chain={chain} />
      </Panel.Split>
    </Panel>
  );
}
