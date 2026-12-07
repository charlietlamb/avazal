import type { TodoStatus } from "@avazal/ui/components/todo-status/todo-status-icon";
import type { ChainState } from "@/ledger/api/contract/chain";

export const CHAIN_TONES = [
  "blocked",
  "moving",
  "waiting",
  "done",
  "stopped",
] as const;

export type ChainTone = (typeof CHAIN_TONES)[number];

export const TONE_LABEL: Readonly<Record<ChainTone, string>> = {
  blocked: "Blocked",
  moving: "Moving",
  waiting: "Waiting",
  done: "Done",
  stopped: "Stopped",
};

const STATE_VIEW: Readonly<
  Record<ChainState, { readonly tone: ChainTone; readonly icon: TodoStatus }>
> = {
  deploy_failed: { tone: "blocked", icon: "blocked" },
  in_progress: { tone: "moving", icon: "doing" },
  in_review: { tone: "moving", icon: "review" },
  todo: { tone: "waiting", icon: "todo" },
  shipped: { tone: "done", icon: "done" },
  closed: { tone: "stopped", icon: "canceled" },
  canceled: { tone: "stopped", icon: "canceled" },
};

export const toneOf = (state: ChainState): ChainTone => STATE_VIEW[state].tone;

export const iconOf = (state: ChainState): TodoStatus => STATE_VIEW[state].icon;
