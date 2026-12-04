import { Effect, Layer } from "effect";
import { JudgeError, LinkJudge } from "../../../src/links/judge";
import { ledgerJudge } from "./spend-ledger";

const [path = "", slug = "", calls = "0", run = "race"] = process.argv.slice(2);

const flaky = Layer.succeed(
  LinkJudge,
  LinkJudge.of({
    model: "race",
    decide: (_state, questions) =>
      questions.length % 2
        ? Effect.fail(new JudgeError({ reason: "upstream 500" }))
        : Effect.succeed({
            answers: {},
            model: "race",
            ms: 0,
            costUsd: 1 / 64,
            usage: { inputTokens: 0, outputTokens: 0 },
          }),
  })
);

const program = Effect.gen(function* () {
  const judge = yield* LinkJudge;
  return yield* Effect.forEach(
    Array.from({ length: Number(calls) }, (_, i) => i),
    (i) =>
      judge
        .decide(
          {},
          Array.from({ length: (i % 2) + 1 }, () => ({
            id: "q",
            text: "",
          })) as never
        )
        .pipe(Effect.either),
    { concurrency: 4 }
  );
}).pipe(
  Effect.provide(
    ledgerJudge(
      path,
      slug,
      run,
      { slugUsd: 0.25, poolUsd: 1 },
      () => 1 / 64
    ).pipe(Layer.provide(flaky))
  )
);

await Effect.runPromise(program);
