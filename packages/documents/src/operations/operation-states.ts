import { DocumentOperationState } from "@avazal/schema/documents/documents";

type State = DocumentOperationState;

export const PUBLISH_LEASE_MS = 60_000;

const MOVES = {
  queued: ["applying", "failed"],
  applying: ["unknown", "failed", "verified", "conflict"],
  unknown: ["unknown", "queued", "failed", "verified"],
  verified: [],
  conflict: [],
  failed: [],
} as const satisfies Record<State, readonly State[]>;

export type MarkState = "queued" | "unknown" | "failed";
export type SettleState = "verified" | "conflict";

export const canMove = (from: State, to: State) =>
  (MOVES[from] as readonly State[]).includes(to);

export const sourcesOf = (to: State): readonly State[] =>
  DocumentOperationState.literals.filter((from) => canMove(from, to));

export const resumableStates: readonly State[] =
  DocumentOperationState.literals.filter((state) => MOVES[state].length > 0);

export const activeStates: readonly State[] = resumableStates.filter(
  (state) => state !== "queued"
);
