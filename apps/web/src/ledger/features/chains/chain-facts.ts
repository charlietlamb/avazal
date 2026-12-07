import type { Chain, ChainState } from "@/ledger/api/contract/chain";

const SHORT_SHA = 7;

export const shortSha = (sha: unknown) =>
  typeof sha === "string" ? sha.slice(0, SHORT_SHA) : undefined;

const ENDED_LABEL: Readonly<Partial<Record<ChainState, string>>> = {
  shipped: "Shipped",
  closed: "Closed",
  canceled: "Canceled",
};

const ENDED_BY: Readonly<Partial<Record<ChainState, readonly string[]>>> = {
  shipped: [
    "linear.issue.moved",
    "github.pull_request.merged",
    "vercel.deployment.succeeded",
    "github.deployment.success",
    "slack.deployment.succeeded",
  ],
  closed: [
    "linear.issue.moved",
    "github.pull_request.closed",
    "github.issue.closed",
  ],
  canceled: ["linear.issue.moved"],
};

const endedAt = (chain: Chain) => {
  const types = ENDED_BY[chain.state] ?? [];
  return (
    chain.items.findLast((event) => types.includes(event.type)) ??
    chain.items.at(-1)
  )?.occurredAt;
};

export const chainFacts = (chain: Chain) => {
  const label = ENDED_LABEL[chain.state];
  const last = endedAt(chain);
  return {
    started: chain.items.at(0)?.occurredAt,
    ended: label && last ? { label, at: last } : undefined,
  };
};
