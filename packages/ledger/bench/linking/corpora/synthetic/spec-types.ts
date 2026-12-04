import type { Recent, Repo } from "./types";

export type PrEvidence =
  | "closing-word"
  | "url"
  | "key"
  | "branch-key"
  | "paraphrase"
  | "paraphrase-people";
export type ThreadEvidence =
  | "url"
  | "key"
  | "pr-number"
  | "caption-number"
  | "paraphrase"
  | "paraphrase-people"
  | "none";
export type SessionEvidence =
  | "session-payload"
  | "branch"
  | "url"
  | "paraphrase";

export interface ThreadSpec {
  readonly evidence: ThreadEvidence;
  readonly hedge?: Recent;
  readonly long: boolean;
  readonly replies: number;
  readonly replyOnly: boolean;
  readonly twoKey?: Recent;
}

export interface Spec {
  readonly branch?: string;
  readonly category: string;
  readonly decoy: boolean;
  readonly forcePr?: { readonly number?: number; readonly repo: Repo };
  readonly prEvidence: readonly PrEvidence[];
  readonly session?: SessionEvidence;
  readonly t0: number;
  readonly threads: readonly ThreadSpec[];
  readonly ticket: boolean;
}
