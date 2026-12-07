import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";
import { showsSampleData } from "@/ledger/api/ledger";
import { Panel } from "@/ledger/components/panel/panel";
import { useScrolledPast } from "@/ledger/components/panel/use-scrolled-past";
import { ChainHeading } from "@/ledger/features/chains/chain-heading";
import { ChainSidebar } from "@/ledger/features/chains/chain-sidebar";
import { LinkedByYou } from "@/ledger/features/chains/linked-by-you";
import { useChainPosition } from "@/ledger/features/chains/use-chain-position";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";
import { EventPaneLayout } from "@/ledger/features/event/event-pane-layout";
import { usePeekEvent } from "@/ledger/features/event/use-peek-event";
import { SuggestedLinks } from "@/ledger/features/suggestions/suggested-links";
import { TimelineSuggestionRow } from "@/ledger/features/suggestions/timeline-suggestion-row";
import { Timeline } from "@/ledger/features/timeline/timeline";
import { useTimeline } from "@/ledger/features/timeline/use-timeline";
import { chainOptions } from "@/ledger/queries/chain-queries";
import { chainSuggestionsOptions } from "@/ledger/queries/suggestion-queries";

export function ChainPage({ chainId }: { readonly chainId: string }) {
  const { data: chain } = useSuspenseQuery(chainOptions(chainId));
  const timeline = useTimeline(chain);
  const peek = usePeekEvent();
  const position = useChainPosition(chain.id);
  const [titleRef, scrolledPast] = useScrolledPast();
  return (
    <EventPaneContext
      value={{ ...peek, chainId: chain.id, events: timeline.events }}
    >
      <Panel>
        <EventPaneLayout eventId={peek.openId}>
          <Panel.Header
            detail={scrolledPast ? chain.title : undefined}
            title={chain.key}
          >
            <Panel.DetailActions position={position} />
          </Panel.Header>
          <Panel.Split>
            <Panel.Main>
              <ChainHeading chain={chain} titleRef={titleRef} />
              <Timeline timeline={timeline} />
              {showsSampleData ? null : (
                <div className="flex flex-col gap-5 pt-2 pb-9 pl-8.5 sm:pl-29.5">
                  <LinkedByYou chain={chain} />
                  <Suspense>
                    <SuggestedLinks
                      query={chainSuggestionsOptions(chain.id)}
                      Row={TimelineSuggestionRow}
                    />
                  </Suspense>
                </div>
              )}
            </Panel.Main>
            {peek.openId ? null : <ChainSidebar chain={chain} />}
          </Panel.Split>
        </EventPaneLayout>
      </Panel>
    </EventPaneContext>
  );
}
