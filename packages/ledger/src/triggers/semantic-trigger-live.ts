import { makeJev } from "@avazal/jev/jev-live";
import { FetchHttpClient } from "@effect/platform";
import {
  Config,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
} from "effect";
import {
  makeSemanticTrigger,
  SemanticTrigger,
  SemanticTriggerOff,
} from "./semantic-trigger";
import { EventTriggersOverride } from "./trigger-config";

const SemanticConfig = Config.option(
  Config.all({
    apiKey: Config.redacted("LEDGER_TRIGGER_JUDGE_API_KEY"),
    url: Config.string("LEDGER_TRIGGER_JUDGE_URL"),
    model: Config.string("LEDGER_TRIGGER_JUDGE_MODEL").pipe(
      Config.withDefault("jev-1.14.0")
    ),
  })
);

const isHttpEndpoint = (value: string) => {
  if (!URL.canParse(value)) {
    return false;
  }
  const endpoint = new URL(value);
  return (
    endpoint.username === "" &&
    endpoint.password === "" &&
    (endpoint.protocol === "https:" ||
      (endpoint.protocol === "http:" &&
        (endpoint.hostname === "127.0.0.1" || endpoint.hostname === "[::1]")))
  );
};

export const SemanticTriggerLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    if (!Option.contains(yield* EventTriggersOverride, true)) {
      return SemanticTriggerOff;
    }
    const config = yield* SemanticConfig;
    if (
      Option.isNone(config) ||
      Redacted.value(config.value.apiKey).trim() === "" ||
      !isHttpEndpoint(config.value.url)
    ) {
      return SemanticTriggerOff;
    }
    return Layer.effect(
      SemanticTrigger,
      Effect.flatMap(
        makeJev({
          ...config.value,
          retrySchedule: Schedule.stop,
          timeout: Duration.seconds(10),
        }),
        makeSemanticTrigger
      )
    ).pipe(Layer.provide(FetchHttpClient.layer));
  })
);
