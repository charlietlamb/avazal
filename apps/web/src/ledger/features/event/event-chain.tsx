import { useQuery } from "@tanstack/react-query";
import { use } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { showsSampleData } from "@/ledger/api/ledger";
import { chainKeyOf } from "@/ledger/features/chains/chain-key-of";
import { EventChainList } from "@/ledger/features/event/event-chain-list";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";
import { chainPreviewOptions } from "@/ledger/queries/chain-queries";

const sampleChainOf = (event: EventView) =>
  showsSampleData ? chainKeyOf(event) : undefined;

export function EventChain({
  event,
  listed,
}: {
  readonly event: EventView;
  readonly listed?: EventView;
}) {
  const here = use(EventPaneContext)?.chainId;
  const chainId = event.chain?.id ?? listed?.chain?.id ?? sampleChainOf(event);
  const { data: chain } = useQuery({
    ...chainPreviewOptions(chainId ?? ""),
    enabled: chainId !== undefined && chainId !== here,
    throwOnError: (_error, query) => query.state.data === undefined,
  });
  return chain && chainId !== here ? (
    <EventChainList chain={chain} eventId={event.id} key={chain.id} />
  ) : null;
}
