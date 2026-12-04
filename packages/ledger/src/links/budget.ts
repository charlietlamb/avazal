import { Effect, Layer, Ref } from "effect";
import { JudgeError, type JudgeQuestion, LinkJudge } from "./judge";

export interface JudgeBudget {
  readonly estimateUsd: (
    state: unknown,
    questions: readonly JudgeQuestion[]
  ) => number;
  readonly maxCalls: number;
  readonly maxUsd: number;
}

export interface Spend {
  readonly calls: number;
  readonly reservedUsd: number;
  readonly usd: number;
}

export const charsUpperBoundUsd =
  (usdPerMillionTokens: number) =>
  (state: unknown, questions: readonly JudgeQuestion[]) =>
    (JSON.stringify({ state, questions }).length * usdPerMillionTokens) /
    1_000_000;

export const makeBudget = (budget: JudgeBudget) =>
  Effect.gen(function* () {
    const spend = yield* Ref.make<Spend>({ calls: 0, usd: 0, reservedUsd: 0 });
    const reserve = (estimate: number) =>
      Ref.modify(spend, (now): [boolean, Spend] => {
        const allowed =
          now.calls < budget.maxCalls &&
          now.usd + now.reservedUsd + estimate <= budget.maxUsd;
        return [
          allowed,
          allowed
            ? {
                ...now,
                calls: now.calls + 1,
                reservedUsd: now.reservedUsd + estimate,
              }
            : now,
        ];
      });
    const settle = (estimate: number, actual: number) =>
      Ref.update(spend, (now) => ({
        ...now,
        usd: now.usd + actual,
        reservedUsd: now.reservedUsd - estimate,
      }));
    return { spend, reserve, settle };
  });

export const budgetedJudge = (budget: JudgeBudget) =>
  Layer.effect(
    LinkJudge,
    Effect.gen(function* () {
      const inner = yield* LinkJudge;
      const { reserve, settle } = yield* makeBudget(budget);
      return LinkJudge.of({
        model: inner.model,
        decide: (state, questions) => {
          const estimate = budget.estimateUsd(state, questions);
          return Effect.gen(function* () {
            if (!(yield* reserve(estimate))) {
              return yield* new JudgeError({ reason: "budget exhausted" });
            }
            return yield* inner.decide(state, questions).pipe(
              Effect.tap((decision) => settle(estimate, decision.costUsd)),
              Effect.tapError(() => settle(estimate, estimate))
            );
          });
        },
      });
    })
  );
