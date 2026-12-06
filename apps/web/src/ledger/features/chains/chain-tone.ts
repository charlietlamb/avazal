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

const TONE_OF: Readonly<Record<ChainState, ChainTone>> = {
  deploy_failed: "blocked",
  in_progress: "moving",
  in_review: "moving",
  todo: "waiting",
  shipped: "done",
  closed: "stopped",
  canceled: "stopped",
};

export const toneOf = (state: ChainState): ChainTone => TONE_OF[state];

export const TONE_ICON = {
  blocked: "blocked",
  moving: "doing",
  waiting: "todo",
  done: "done",
  stopped: "canceled",
} as const satisfies Record<ChainTone, string>;
