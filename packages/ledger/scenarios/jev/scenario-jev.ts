import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Redacted, Schedule } from "effect";
import {
  JEV_TIMEOUT,
  JEV_URL,
  makeJev,
  type Questions,
} from "../../../ai/src/services/jev/jev";
import type { makeJevMeter } from "./meter";
import { SCENARIO_JEV_MODEL, scenarioJevCostUsd } from "./pricing";

type JevMeter = Effect.Effect.Success<ReturnType<typeof makeJevMeter>>;

export const makeScenarioJev = (meter: JevMeter) =>
  Effect.gen(function* () {
    const apiKey = yield* Config.redacted("TYPESAFE_API_KEY").pipe(
      Config.validate({
        message: "A scoped TypeSafe API key is required",
        validation: (key) => Redacted.value(key).trim().length > 0,
      })
    );
    const jev = yield* makeJev({
      apiKey,
      model: SCENARIO_JEV_MODEL,
      retrySchedule: Schedule.recurs(0),
      timeout: JEV_TIMEOUT,
      url: JEV_URL,
    }).pipe(Effect.provide(FetchHttpClient.layer));

    const decide = <Q extends Questions>(
      stage: string,
      state: unknown,
      questions: Q
    ) =>
      meter
        .measure(
          stage,
          jev.decide(state, questions).pipe(
            Effect.provideService(FetchHttpClient.RequestInit, {
              redirect: "error",
            }),
            Effect.timed,
            Effect.map(([duration, { answers, model, usage }]) => ({
              answers,
              model,
              usage: {
                inputTokens: usage.input_tokens,
                outputTokens: usage.output_tokens,
              },
              costUsd: scenarioJevCostUsd(usage.input_tokens),
              ms: Duration.toMillis(duration),
            }))
          )
        )
        .pipe(Effect.withSpan("ScenarioJev.decide"));

    return { decide };
  });
