import { Duration, Effect, Either } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../../src/links/judge";
import { asOfView } from "../../arena/as-of-view";
import type { JevClient } from "../../arena/contract";
import type { ArenaRow } from "../../arena/score";
import type { Arena } from "../../arena/tiers";
import type { Arm } from "./experiment";
import { evaluate } from "./index";

export const arms = [
  "static",
  "agentic",
  "cascade",
] as const satisfies readonly Arm[];

interface ComparisonRow extends ArenaRow {
  readonly readKeys: readonly string[];
  readonly routed: boolean;
}

export const compare = ({ world, focals }: Arena) =>
  Effect.gen(function* () {
    const jev = yield* LinkJudge;
    return yield* Effect.forEach(focals, (focal) => {
      const view = asOfView(world.inputs, world.set.people, focal);
      return Effect.forEach(arms, (arm) => {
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
        return evaluate(arm, focal, view, metered).pipe(
          Effect.either,
          Effect.timed,
          Effect.map(([duration, outcome]): ComparisonRow => {
            const result = Either.isRight(outcome) ? outcome.right : undefined;
            const failure = Either.isLeft(outcome)
              ? outcome.left.message
              : undefined;
            return {
              focal,
              calls,
              ms: Duration.toMillis(duration),
              decisions: result?.decisions ?? [],
              readKeys: result?.readKeys ?? [],
              routed: (result?.routed.length ?? 0) > 0,
              ...(failure ? { failure } : {}),
              ...(result?.failed
                ? { failure: "lookup or rescoring denied" }
                : {}),
            };
          })
        );
      });
    });
  }).pipe(Effect.withSpan("ArenaAgentic.compare"));

export type Comparison = Effect.Effect.Success<ReturnType<typeof compare>>;
