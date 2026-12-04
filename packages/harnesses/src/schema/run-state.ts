import { Schema } from "effect";

export const RunState = Schema.Literal(
  "queued",
  "working",
  "needs_input",
  "review",
  "done",
  "failed",
  "cancelled",
  "undone"
);
export type RunState = typeof RunState.Type;

export const FINAL_STATES = [
  "done",
  "failed",
  "cancelled",
  "undone",
] as const satisfies readonly RunState[];

const FINAL: ReadonlySet<RunState> = new Set(FINAL_STATES);

export const isFinal = (state: RunState) => FINAL.has(state);

export const nextRunState = (current: RunState, next: RunState): RunState => {
  if (!isFinal(current)) {
    return next;
  }
  return current === "done" && next === "undone" ? next : current;
};
