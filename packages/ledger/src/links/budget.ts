import { Effect, Layer, Ref } from "effect";
import { JudgeError, LinkJudge } from "./judge";

export interface JudgeBudget {
  readonly maxCalls: number;
  readonly maxUsd: number;
}

interface Spend {
  readonly calls: number;
  readonly usd: number;
  readonly worstCallUsd: number;
}

export const budgetedJudge = (budget: JudgeBudget) =>
  Layer.effect(
    LinkJudge,
    Effect.gen(function* () {
      const inner = yield* LinkJudge;
      const spend = yield* Ref.make<Spend>({
        calls: 0,
        usd: 0,
        worstCallUsd: 0,
      });
      const reserve = Ref.modify(spend, (now): [boolean, Spend] => {
        const allowed =
          now.calls < budget.maxCalls &&
          now.usd + now.worstCallUsd < budget.maxUsd;
        return [allowed, allowed ? { ...now, calls: now.calls + 1 } : now];
      });
      return LinkJudge.of({
        model: inner.model,
        decide: (state, questions) =>
          Effect.gen(function* () {
            if (!(yield* reserve)) {
              return yield* new JudgeError({ reason: "budget exhausted" });
            }
            const decision = yield* inner.decide(state, questions);
            yield* Ref.update(spend, (now) => ({
              ...now,
              usd: now.usd + decision.costUsd,
              worstCallUsd: Math.max(now.worstCallUsd, decision.costUsd),
            }));
            return decision;
          }),
      });
    })
  );
