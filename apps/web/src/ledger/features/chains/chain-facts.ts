import type { Chain, ChainState } from "@/ledger/api/contract/chain";

const SHORT_SHA = 7;

export const shortSha = (sha: unknown) =>
  typeof sha === "string" ? sha.slice(0, SHORT_SHA) : undefined;

const ENDED_LABEL: Readonly<Partial<Record<ChainState, string>>> = {
  shipped: "Shipped",
  closed: "Closed",
  canceled: "Canceled",
};

export const chainFacts = (chain: Chain) => {
  const label = ENDED_LABEL[chain.state];
  const last = chain.items.at(-1)?.occurredAt;
  return {
    started: chain.items.at(0)?.occurredAt,
    ended: label && last ? { label, at: last } : undefined,
  };
};
