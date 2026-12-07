import { Effect, Layer } from "effect";
import { FireDispatch } from "../fire-dispatch";
import { TriggerConfig } from "../trigger-config";
import { TriggerMatcher } from "../trigger-matcher";

export const TriggerWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const { enabled } = yield* TriggerConfig;
    if (enabled) {
      yield* Effect.forkScoped((yield* TriggerMatcher).run);
      yield* Effect.forkScoped((yield* FireDispatch).run);
    }
  })
);
