import { createHash } from "node:crypto";
import { Effect, Layer } from "effect";
import { type JudgeDecision, type JudgeQuestion, LinkJudge } from "./judge";
import { PROMPT_VERSION } from "./prompts";

export const judgeInputHash = (
  model: string,
  state: unknown,
  questions: readonly JudgeQuestion[]
) =>
  createHash("sha256")
    .update(JSON.stringify([PROMPT_VERSION, model, state, questions]))
    .digest("hex")
    .slice(0, 32);

export const cachedJudge = Layer.effect(
  LinkJudge,
  Effect.gen(function* () {
    const inner = yield* LinkJudge;
    const store = new Map<string, JudgeDecision>();
    return LinkJudge.of({
      model: inner.model,
      decide: (state, questions) => {
        const key = judgeInputHash(inner.model, state, questions);
        const hit = store.get(key);
        return hit
          ? Effect.succeed({
              ...hit,
              cached: true,
              costUsd: 0,
              ms: 0,
              usage: { inputTokens: 0, outputTokens: 0 },
            })
          : inner
              .decide(state, questions)
              .pipe(
                Effect.tap((decision) =>
                  Effect.sync(() => store.set(key, decision))
                )
              );
      },
    });
  })
);
