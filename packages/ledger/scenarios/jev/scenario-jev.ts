import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Redacted, Schedule } from "effect";
import {
  JEV_TIMEOUT,
  JEV_URL,
  JevError,
  makeJev,
  type Questions,
} from "../../../ai/src/services/jev/jev";
import type { makeJevMeter } from "./meter";
import { SCENARIO_JEV_MODEL, scenarioJevCostUsd } from "./pricing";

type JevMeter = Effect.Effect.Success<ReturnType<typeof makeJevMeter>>;

export const makeScenarioJev = (meter: JevMeter, orgId: string) =>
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
      Effect.gen(function* () {
        const entries = Object.entries(questions);
        const key = yield* Effect.try({
          try: () =>
            JSON.stringify([
              orgId,
              SCENARIO_JEV_MODEL,
              state,
              Object.fromEntries(
                entries.map(([name, question]) => [name, question.wire])
              ),
            ]),
          catch: () => new JevError({ reason: "jev body unencodable" }),
        });
        const { decision, replayed } = yield* meter.measureReplay(
          stage,
          { key, questions: entries.length },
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
        );
        return replayed
          ? {
              ...decision,
              usage: { inputTokens: 0, outputTokens: 0 },
              costUsd: 0,
              ms: 0,
            }
          : decision;
      }).pipe(Effect.withSpan("ScenarioJev.decide"));

    return { decide };
  });
