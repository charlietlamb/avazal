import type { JevShape } from "@avazal/jev/jev";
import { jevConfig, makeJev } from "@avazal/jev/jev-live";
import { JevMeter, meteredAsk } from "@avazal/jev/jev-meter";
import { Question } from "@avazal/jev/question";
import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Layer, Option } from "effect";
import { type JudgeQuestion, LinkJudge } from "./link-judge";

const LEDGER_JEV = {
  model: "jev-1.14.0",
  modelKey: "LEDGER_JEV_MODEL",
  timeout: Duration.seconds(30),
};

export const LedgerJevConfig = Config.option(jevConfig(LEDGER_JEV));

const questionsOf = (questions: readonly JudgeQuestion[]) =>
  Object.fromEntries(
    questions.map(({ name, instructions, criteria }) => [
      name,
      Question.noul({ instructions, criteria }),
    ])
  );

export const makeLinkJudge = (jev: JevShape, model: string) =>
  Effect.map(JevMeter, (meter) => {
    const ask = meteredAsk(jev, meter);
    return {
      model,
      decide: (
        state: unknown,
        questions: readonly JudgeQuestion[],
        orgId: string
      ) =>
        ask(
          { account: orgId, meter: "links" },
          questionsOf(questions),
          state
        ).pipe(
          Effect.map(({ answers, model: answered }) => ({
            model: answered,
            answers,
          })),
          Effect.withSpan("LinkJudge.decide")
        ),
    };
  });

export const LinkJudgeLive = Layer.effect(
  LinkJudge,
  Effect.gen(function* () {
    const config = yield* LedgerJevConfig;
    if (Option.isNone(config)) {
      yield* Effect.logWarning("ledger judge off: TYPESAFE_API_KEY is unset");
      return Option.none();
    }
    const jev = yield* makeJev(config.value);
    return Option.some(yield* makeLinkJudge(jev, config.value.model));
  })
).pipe(Layer.provide(FetchHttpClient.layer));
