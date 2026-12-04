import { hashedRunId } from "@avazal/agents/services/run-ids";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import { nativeEventKey } from "@avazal/schema/ambient/triggers/native-event";
import type { SlackNativeInput } from "@avazal/schema/ambient/triggers/native-slack";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import { readsOf, scheduleOf } from "@avazal/schema/ambient/triggers/trigger";
import { Effect, Either, Option } from "effect";
import type { Admitted } from "../../domain/triggers/admit";
import { scheduleZone } from "../../domain/triggers/schedule";
import type { StoredTrigger } from "../../repositories/trigger-store";
import type { TriggerStart } from "../dispatch/trigger-runs";

type NativeAdmission = Extract<Admitted, { readonly executor: "native" }>;

export const nativeStart = Effect.fn("NativeSlack.prepare")(function* (
  stored: StoredTrigger,
  fired: Fired,
  admission: NativeAdmission,
  previewId?: AgentRunId
) {
  const { trigger, revision, organizationId } = stored;
  if (revision === undefined) {
    return Option.none();
  }
  const common = {
    ...admission.settings,
    prompt: trigger.prompt,
    ruleRevision: revision,
    templateVersion: 1,
  } as const;
  if (fired._tag === "Matched" && Option.isSome(admission.thread)) {
    const { message } = admission.thread.value;
    const event = {
      _tag: "SlackMessage",
      occurredAt: message.sentAt,
      conversationId: message.conversationId,
      threadRootId: message.thread?.rootId ?? message.id,
      messageId: message.id,
    } as const;
    return Option.some<TriggerStart>({
      cause: "message",
      nativeInput: { ...common, event, readScope: [event.conversationId] },
      fire: { source: event.conversationId, threadRootId: event.threadRootId },
      ...(fired.score === undefined ? {} : { score: fired.score }),
      runId: hashedRunId(
        organizationId,
        "native",
        trigger.id,
        nativeEventKey(event)
      ),
      overlap: false,
    });
  }
  const schedule = scheduleOf(trigger.when);
  if (
    fired._tag !== "Due" ||
    (previewId === undefined && Option.isNone(schedule))
  ) {
    return Option.none();
  }
  const since = yield* Option.match(schedule, {
    onNone: () => Effect.succeed(fired.slot),
    onSome: (source) =>
      Effect.map(scheduleZone(stored.ownerTimeZone), (zone) =>
        Either.getOrElse(
          previousSlot(source, zone, fired.slot),
          () => fired.slot
        )
      ),
  });
  const event: SlackNativeInput["event"] =
    previewId === undefined
      ? {
          _tag: "ScheduleWindow",
          occurredAt: fired.slot,
          ruleId: trigger.id,
          since,
        }
      : { _tag: "Preview", occurredAt: fired.slot, since };
  return Option.some<TriggerStart>({
    cause: previewId === undefined ? "schedule" : "manual",
    nativeInput: {
      ...common,
      event,
      readScope: readsOf(trigger.when),
    },
    fire: { source: null },
    runId:
      event._tag === "ScheduleWindow"
        ? hashedRunId(
            organizationId,
            "native",
            trigger.id,
            nativeEventKey(event)
          )
        : (previewId as AgentRunId),
    overlap: previewId === undefined,
  });
});
