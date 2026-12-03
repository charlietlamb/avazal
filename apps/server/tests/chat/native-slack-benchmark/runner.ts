import { NativeRun } from "@avazal/agents/ports/native-run";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { SlackNative } from "@avazal/ambient/ports/slack-native";
import { NativeSlackRunnerLive } from "@avazal/ambient/services/native/native-runner";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { ChatTokensLive } from "@avazal/chat-sync/services/connections/chat-tokens";
import { SlackWireLive } from "@avazal/slack/transport/wire";
import { Clock, Duration, Effect, Layer } from "effect";
import { makeNativeSlackProvider } from "../../../src/agents/native-slack-provider";

export const makeWorker = () => {
  const calls = { model: 0 };
  const runs = new Map<
    string,
    { queueMs: number; ageMs?: number; messageId: string }
  >();
  const adapter = Layer.effect(
    SlackNative,
    Effect.gen(function* () {
      const provider = yield* makeNativeSlackProvider;
      return SlackNative.of({
        ...provider,
        modelAvailable: () => true,
        decide: (_owner, _input, evidence) =>
          Effect.sync(() => {
            calls.model += 1;
            return {
              _tag: "SlackResult",
              text: "Checkout is unavailable.",
              sources: evidence.map(({ source }) => source),
              resolvedModel: "benchmark-recorded-v1",
            };
          }),
      });
    })
  ).pipe(
    Layer.provide(
      Layer.mergeAll(
        ChatPreferencesStoreLive,
        ChatTokensLive,
        SlackWireLive.pipe(
          Layer.provide(
            Layer.succeed(RateBudgets, {
              reserve: () => Effect.succeed(Duration.zero),
              penalize: () => Effect.void,
            })
          )
        )
      )
    )
  );
  const observedRunner = Layer.effect(
    NativeRun,
    Effect.map(NativeRun, (native) =>
      NativeRun.of({
        step: (row, lease) =>
          Effect.gen(function* () {
            const input = row.nativeInput;
            if (
              input === null ||
              "_tag" in input ||
              input.event._tag !== "SlackMessage"
            ) {
              return yield* native.step(row, lease);
            }
            const existing = runs.get(row.id);
            const started = yield* Clock.currentTimeMillis;
            const sample = existing ?? {
              queueMs: started - row.createdAt.getTime(),
              messageId: input.event.messageId,
            };
            runs.set(row.id, sample);
            const next = yield* native.step(row, lease);
            if (next === "done") {
              sample.ageMs =
                (yield* Clock.currentTimeMillis) -
                input.event.occurredAt.getTime();
            }
            return next;
          }),
      })
    )
  ).pipe(Layer.provide(NativeSlackRunnerLive.pipe(Layer.provide(adapter))));
  return {
    calls,
    runs,
    watcher: RunWatcherLive.pipe(Layer.provide(observedRunner)),
  };
};
