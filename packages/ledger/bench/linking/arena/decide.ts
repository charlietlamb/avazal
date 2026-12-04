import { Duration, Effect } from "effect";
import type { JudgeDecision } from "../../../src/links/judge";
import type { LinkInput } from "../../../src/links/link-input";
import type { AsOfView, JevClient, LinkApproach } from "./contract";
import type { ArenaRow } from "./score";

const reasonOf = (error: { readonly message: string }) =>
  "reason" in error && typeof error.reason === "string"
    ? error.reason
    : error.message;

export const decideRow = (
  approach: LinkApproach,
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient
) => {
  const calls: JudgeDecision[] = [];
  const failures: string[] = [];
  const metered: JevClient = {
    model: jev.model,
    decide: (state, questions) =>
      jev.decide(state, questions).pipe(
        Effect.tap((decision) => Effect.sync(() => calls.push(decision))),
        Effect.tapError(({ reason }) =>
          Effect.sync(() => failures.push(reason))
        )
      ),
  };
  return approach.decide(focal, view, metered).pipe(
    Effect.either,
    Effect.timed,
    Effect.map(([duration, outcome]): ArenaRow => {
      const base = {
        focal,
        calls,
        failedCalls: failures.length,
        ms: Math.round(Duration.toMillis(duration)),
      };
      if (outcome._tag === "Left") {
        return { ...base, decisions: [], failure: reasonOf(outcome.left) };
      }
      return failures.length
        ? {
            ...base,
            decisions: [],
            failure: `${failures.length} judge calls failed without failing the approach: ${failures[0]}`,
          }
        : { ...base, decisions: outcome.right };
    })
  );
};
