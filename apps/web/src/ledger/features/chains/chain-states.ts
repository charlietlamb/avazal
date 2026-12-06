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

export const STATE_DOT: Readonly<Record<ChainState, string>> = {
  todo: "shadow-[inset_0_0_0_1px_var(--color-ink-subtle)]",
  in_progress: "bg-warning",
  in_review: "bg-mention",
  deploy_failed: "bg-destructive",
  shipped: "bg-success",
  closed: "bg-ink-subtle",
  canceled: "shadow-[inset_0_0_0_1px_var(--color-ink-ghost)]",
};

const ENDED: ReadonlySet<ChainState> = new Set(["closed", "canceled"]);

export const isEnded = (state: ChainState) => ENDED.has(state);
