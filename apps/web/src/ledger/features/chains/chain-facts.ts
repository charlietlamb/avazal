import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";

const SHORT_SHA = 7;

export const shortSha = (sha: unknown) =>
  typeof sha === "string" ? sha.slice(0, SHORT_SHA) : undefined;

const isPullRequest = (event: EventView) =>
  event.type.startsWith("github.pull_request");

export const chainFacts = (chain: Chain) => {
  const first = chain.items.at(0);
  const last = chain.items.at(-1);
  return {
    pullRequest: chain.items.find(isPullRequest)?.data?.number,
    commit: shortSha(
      chain.items.findLast((event) => event.data?.mergeCommitSha)?.data
        ?.mergeCommitSha
    ),
    started: first?.occurredAt,
    shipped: chain.state === "shipped" ? last?.occurredAt : undefined,
  };
};
