import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { positionIn } from "@/ledger/components/panel/panel-position";
import { groupChains } from "@/ledger/features/chains/filter-chains";
import { cachedChainLists } from "@/ledger/queries/chain-queries";

export function useChainPosition(chainId: string) {
  const navigate = useNavigate();
  const order = cachedChainLists(useQueryClient())
    .map((chains) =>
      groupChains(chains).flatMap((group) => group.chains.map(({ id }) => id))
    )
    .find((ids) => ids.includes(chainId));
  return order === undefined
    ? null
    : positionIn(order, chainId, (id) =>
        navigate({ params: { chainId: id }, to: "/chains/$chainId" })
      );
}
