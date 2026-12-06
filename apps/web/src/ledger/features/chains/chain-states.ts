import type { ChainState } from "@/ledger/api/contract/chain";

export const STATE_LABEL: Readonly<Record<ChainState, string>> = {
  todo: "Todo",
  in_progress: "In progress",
  in_review: "In review",
  deploy_failed: "Deploy failed",
  shipped: "Shipped",
  closed: "Closed",
  canceled: "Canceled",
};

const ENDED: ReadonlySet<ChainState> = new Set(["closed", "canceled"]);

export const isEnded = (state: ChainState) => ENDED.has(state);
