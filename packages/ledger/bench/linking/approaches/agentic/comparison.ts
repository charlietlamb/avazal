import { Duration, Effect, Either } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../../src/links/judge";
import { asOfView } from "../../arena/as-of-view";
import type { JevClient } from "../../arena/contract";
import type { ArenaRow } from "../../arena/score";
import type { Arena } from "../../arena/tiers";
import type { Arm } from "./experiment";
import { evaluate, type Trial } from "./index";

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
        const metered: JevClient = {
          model: jev.model,
          decide: (state, questions) =>
            jev.decide(state, questions).pipe(
              Effect.tap((decision) =>
                Effect.sync(() => {
                  calls.push(decision);
                })
              )
            ),
        };
        return evaluate(arm, focal, view, metered, trial).pipe(
          Effect.either,
          Effect.timed,
          Effect.map(([duration, outcome]): ComparisonRow => {
            const base = { focal, calls, ms: Duration.toMillis(duration) };
            if (Either.isLeft(outcome)) {
              return {
                ...base,
                decisions: [],
                readKeys: [],
                routed: false,
                failure: outcome.left.message,
              };
            }
            const { decisions, readKeys, routed, failed } = outcome.right;
            return {
              ...base,
              decisions,
              readKeys,
              routed: routed.length > 0,
              ...(failed ? { failure: "lookup or rescoring denied" } : {}),
            };
          })
        );
      });
    });
  }).pipe(Effect.withSpan("ArenaAgentic.compare"));

export type Comparison = Effect.Effect.Success<ReturnType<typeof compare>>;
