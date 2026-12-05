import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";

const isPullRequest = (event: EventView) =>
  event.type.startsWith("github.pull_request");

export const chainFacts = (chain: Chain) => {
  const first = chain.items.at(0);
  const last = chain.items.at(-1);
  return {
    pullRequest: chain.items.find(isPullRequest)?.data?.number,
    commit: chain.items.findLast((event) => event.data?.commit)?.data?.commit,
    started: first?.occurredAt,
    shipped: chain.state === "shipped" ? last?.occurredAt : undefined,
  };
};
