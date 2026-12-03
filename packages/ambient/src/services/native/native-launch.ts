import { NativeRun } from "@avazal/agents/ports/native-run";
import { viewOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import type { RunQuota } from "@avazal/agents/repositories/run-store-shape";
import { RunWake } from "@avazal/agents/services/run-wake";
import { AgentRejected } from "@avazal/schema/agents/runs/errors";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  NativeProgress,
  type SlackNativeInput,
} from "@avazal/schema/ambient/triggers/native-slack";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { Effect, Option, Schema } from "effect";
import { SlackNative } from "../../ports/slack-native";

export const makeNativeLaunch = Effect.gen(function* () {
  const runner = yield* Effect.serviceOption(NativeRun);
  const slack = yield* Effect.serviceOption(SlackNative);
  const store = yield* Effect.serviceOption(RunStore);
  const wake = yield* Effect.serviceOption(RunWake);
  const available = [runner, slack, store, wake].every(
    (service) => service._tag === "Some"
  );
  const nativeEnabled = (organizationId: string) =>
    available &&
    Option.exists(
      slack,
      (adapter) => adapter.enabledFor?.(organizationId) !== false
    );

  const launchNative = Effect.fn("TriggerRuns.launchNative")(function* (
    trigger: Trigger,
    member: Member,
    runId: AgentRunId,
    input: SlackNativeInput,
    quota: RunQuota
  ) {
    const unavailable = new AgentRejected({
      reason: "rejected",
      message: "Native trigger execution is unavailable.",
    });
    if (
      !nativeEnabled(member.organizationId) ||
      Option.isNone(store) ||
      Option.isNone(wake)
    ) {
      return yield* unavailable;
    }
    const runs = store.value;
    const { event } = input;
    const inserted = yield* runs
      .createSlackWithin(
        {
          id: runId,
          organizationId: member.organizationId,
          requesterUserId: member.userId,
          executor: "native",
          connectionId: null,
          access: "key",
          harness: "claude",
          title: trigger.name,
          target: null,
          state: "queued",
          externalId: null,
          externalUrl: null,
          source:
            event._tag === "SlackMessage"
              ? {
                  _tag: "ChatThread",
                  conversationId: event.conversationId,
                  threadRootId: event.threadRootId,
                  messageId: event.messageId,
                  label: trigger.name,
                }
              : { _tag: "Direct" },
          bound: false,
          cursor: null,
          nativeInput: input,
          nativeProgress: Schema.encodeSync(NativeProgress)({
            execution: { _tag: "Queued" },
            delivery: { _tag: "Pending" },
            attempts: 0,
          }),
        },
        quota
      )
      .pipe(
        Effect.withSpan("TriggerRuns.queueNative", { captureStackTrace: false })
      );
    yield* wake.value.nudge.pipe(
      Effect.withSpan("TriggerRuns.wakeNative", { captureStackTrace: false })
    );
    const row = Option.isSome(inserted)
      ? inserted
      : yield* runs.find(member, runId);
    return Option.isSome(row) ? viewOf(row.value) : yield* unavailable;
  });

  return { launchNative, nativeEnabled };
});
