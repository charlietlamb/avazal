import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Chain } from "@/ledger/api/contract/chain";
import { chainKeys } from "@/ledger/queries/chain-queries";
import {
  type LinkDecision,
  type LinkPair,
  type Suggestion,
  suggestionKeys,
} from "@/ledger/queries/suggestion-queries";

const chainDetails = [...chainKeys.all, "detail"] as const;

const samePair = (a: LinkPair) => (b: LinkPair) =>
  a.from === b.from && a.to === b.to && a.rel === b.rel;

const unlisted =
  (links: readonly LinkPair[]) =>
  (link: LinkPair): boolean =>
    !links.some(samePair(link));

const holds = (chain: Chain, ref: string) =>
  ref === chain.anchor ||
  chain.items.some(({ id, subject }) => id === ref || subject === ref);

const decided = (
  chain: Chain,
  links: readonly LinkPair[],
  decision: LinkDecision
): Chain => {
  const kept = chain.confirmedLinks.filter(unlisted(links));
  const joined = links.filter(
    ({ from, to }) => holds(chain, from) || holds(chain, to)
  );
  return {
    ...chain,
    confirmedLinks: decision === "confirm" ? [...kept, ...joined] : kept,
  };
};

export const applyLinkDecision = async (
  client: QueryClient,
  links: readonly LinkPair[],
  decision: LinkDecision
) => {
  await Promise.all([
    client.cancelQueries({ queryKey: chainDetails }),
    client.cancelQueries({ queryKey: suggestionKeys }),
  ]);
  const saved: [QueryKey, unknown][] = [
    ...client.getQueriesData({ queryKey: chainDetails }),
    ...client.getQueriesData({ queryKey: suggestionKeys }),
  ];
  client.setQueriesData<readonly Suggestion[]>(
    { queryKey: suggestionKeys },
    (suggestions) =>
      suggestions?.filter(({ decide }) => unlisted(links)(decide))
  );
  client.setQueriesData<Chain>({ queryKey: chainDetails }, (chain) =>
    chain && "confirmedLinks" in chain ? decided(chain, links, decision) : chain
  );
  return () => {
    for (const [key, data] of saved) {
      client.setQueryData(key, data);
    }
  };
};
