import type { ChainState } from "@/ledger/api/contract/chain";

export const STATE_LABEL: Readonly<Record<ChainState, string>> = {
  todo: "Todo",
  in_progress: "In progress",
  in_review: "In review",
  deploy_failed: "Deploy failed",
  shipped: "Shipped",
};

export const STATE_DOT: Readonly<Record<ChainState, string>> = {
  todo: "shadow-[inset_0_0_0_1px_var(--color-ink-subtle)]",
  in_progress: "bg-warning",
  in_review: "bg-mention",
  deploy_failed: "bg-destructive",
  shipped: "bg-success",
};
