import type { SlackNative } from "@avazal/ambient/ports/slack-native";
import type { NativeExecution } from "@avazal/schema/ambient/triggers/native-slack";
import { Effect } from "effect";

type Decide = typeof SlackNative.Service.decide;

const unavailable = {
  _tag: "ExecutionBlocked",
  reason: "model_unavailable",
} as const satisfies Extract<NativeExecution, { _tag: "ExecutionBlocked" }>;

const decide: Decide = () =>
  Effect.succeed(unavailable).pipe(Effect.withSpan("NativeSlackClaude.decide"));

export const makeNativeSlackDecide = Effect.succeed(decide);
