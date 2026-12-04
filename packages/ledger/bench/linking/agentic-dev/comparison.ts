import { Duration, Effect, Either } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../src/links/judge";
import type { Arm } from "../approaches/agentic/experiment";
import { evaluate, type Trial } from "../approaches/agentic/index";
import { asOfView } from "../arena/as-of-view";
import type { JevClient } from "../arena/contract";
import type { ArenaRow } from "../arena/score";
import type { Arena } from "../arena/tiers";

export const arms = [
  "static",
  "agentic",
  "cascade",
] as const satisfies readonly Arm[];

interface ComparisonRow extends ArenaRow {
  readonly readKeys: readonly string[];
  readonly routed: boolean;
}

export interface Point {
  readonly arm: Arm;
  readonly trial?: Trial;
}

export const compare = (
  { world, focals }: Arena,
  points: readonly Point[] = arms.map((arm) => ({ arm }))
) =>
  Effect.gen(function* () {
    const jev = yield* LinkJudge;
    return yield* Effect.forEach(focals, (focal) => {
      const view = asOfView(world.inputs, world.set.people, focal);
      return Effect.forEach(points, ({ arm, trial }) => {
        const calls: JudgeDecision[] = [];
        const failures: string[] = [];
        const metered: JevClient = {
          model: jev.model,
          decide: (state, questions) =>
            jev.decide(state, questions).pipe(
              Effect.tap((decision) =>
                Effect.sync(() => {
                  calls.push(decision);
                })
              ),
              Effect.tapError(({ reason }) =>
                Effect.sync(() => failures.push(reason))
              )
            ),
        };
        return evaluate(arm, focal, view, metered, trial).pipe(
          Effect.either,
          Effect.timed,
          Effect.map(([duration, outcome]): ComparisonRow => {
            const base = {
              focal,
              calls,
              failedCalls: failures.length,
              ms: Duration.toMillis(duration),
            };
            const result = Either.match(outcome, {
              onLeft: ({ reason }) => ({
                decisions: [],
                readKeys: [],
                routed: false,
                failure: reason,
              }),
              onRight: ({ decisions, readKeys, routed, failed }) => ({
                decisions,
                readKeys,
                routed: routed.length > 0,
                failure: failed ? "lookup or rescoring denied" : undefined,
              }),
            });
            const failure = failures[0] ?? result.failure;
            return {
              ...base,
              ...result,
              decisions: failure ? [] : result.decisions,
              failure,
            };
          })
        );
      });
    });
  }).pipe(Effect.withSpan("ArenaAgentic.compare"));

export type Comparison = Effect.Effect.Success<ReturnType<typeof compare>>;
