import type { SlackNative } from "@avazal/ambient/ports/slack-native";
import type {
  NativeExecution,
  SlackDecision,
} from "@avazal/schema/ambient/triggers/native-slack";
import { Context, Effect, Option } from "effect";

type Decide = typeof SlackNative.Service.decide;

export class NativeSlackClaude extends Context.Tag(
  "@avazal/server/NativeSlackClaude"
)<
  NativeSlackClaude,
  {
    readonly decide: (
      ...args: Parameters<Decide>
    ) => Effect.Effect<typeof SlackDecision.Type>;
  }
>() {}

const unavailable = {
  _tag: "ExecutionBlocked",
  reason: "model_unavailable",
} as const satisfies Extract<NativeExecution, { _tag: "ExecutionBlocked" }>;

export const makeNativeSlackDecide = Effect.gen(function* () {
  const claude = yield* Effect.serviceOption(NativeSlackClaude);

  const decide: Decide = Effect.fn("NativeSlackClaude.decide")(
    (...args: Parameters<Decide>) =>
      Option.match(claude, {
        onNone: () => Effect.succeed(unavailable),
        onSome: (capability): ReturnType<Decide> => capability.decide(...args),
      })
  );

  return { decide, modelAvailable: () => Option.isSome(claude) };
});
