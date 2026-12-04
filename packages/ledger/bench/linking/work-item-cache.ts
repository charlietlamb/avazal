import { existsSync, readFileSync } from "node:fs";
import { Effect, Layer, Schema } from "effect";
import { LinkJudge } from "../../src/links/judge";
import { judgeInputHash } from "../../src/links/judge-cache";

const CacheEntry = Schema.Struct({
  key: Schema.String,
  decision: Schema.Struct({
    answers: Schema.Record({
      key: Schema.String,
      value: Schema.Number.pipe(Schema.between(0, 1)),
    }),
    costUsd: Schema.NonNegative,
    model: Schema.String,
    ms: Schema.NonNegative,
    usage: Schema.Struct({
      inputTokens: Schema.NonNegativeInt,
      outputTokens: Schema.NonNegativeInt,
    }),
  }),
});

const decodeEntry = Schema.decodeUnknownSync(Schema.parseJson(CacheEntry));

export const workItemCacheJudge = (path: string, model: string) => {
  if (!existsSync(path)) {
    throw new Error(
      `No Jev cache at ${path}. Cache-only replay needs answers recorded by an earlier run with TYPESAFE_API_KEY set; without one, use --receipt-only (work-item rescore) or --dry (arena).`
    );
  }
  const entries = readFileSync(path, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => decodeEntry(line));
  const answers = new Map(
    entries
      .filter((entry) => entry.decision.model === model)
      .map(({ key, decision }) => [key, decision])
  );
  if (answers.size === 0) {
    throw new Error(`No ${model} answers in Jev cache: ${path}`);
  }
  return Layer.succeed(
    LinkJudge,
    LinkJudge.of({
      model,
      decide: (state, questions) => {
        const key = judgeInputHash(model, state, questions);
        const hit = answers.get(key);
        return hit
          ? Effect.succeed({ ...hit, cached: true })
          : Effect.die(new Error(`Jev cache miss (${model}): ${key}`));
      },
    })
  );
};
