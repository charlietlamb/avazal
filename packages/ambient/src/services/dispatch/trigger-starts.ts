import {
  scheduleRunId,
  threadKey,
  triggerRunId,
} from "@avazal/agents/services/run-ids";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Effect, Either, Option } from "effect";
import type { Admitted } from "../../domain/triggers/admit";
import { scheduleZone } from "../../domain/triggers/schedule";
import type { StoredTrigger } from "../../repositories/trigger-store";
import { nativeStart } from "../native/native-start";
import type { Matched } from "../trigger-matches";
import { scheduleDraft, triggerDraft } from "./trigger-packet";
import type { ConnectedTriggerStart, TriggerStart } from "./trigger-runs";

const matchedStart = (
  trigger: Trigger,
  fired: Matched,
  {
    agent,
    member,
    thread,
  }: Extract<Admitted, { readonly executor: "connected" }>
): Option.Option<ConnectedTriggerStart> =>
  Option.map(thread, ({ page, message }) => {
    const threadRootId = message.thread?.rootId ?? message.id;
    const items = fired.score?.items ?? [];
    return {
      cause: "message",
      draft: triggerDraft(trigger, agent, page, message, items),
      fire: { source: fired.conversationId, threadRootId, items },
      ...(fired.score === undefined ? {} : { score: fired.score }),
      runId: triggerRunId(
        member.organizationId,
        trigger.id,
        fired.conversationId,
        message.id
      ),
      thread: threadKey(
        member.organizationId,
        fired.conversationId,
        threadRootId
      ),
      overlap: false,
    };
  });

const dueStart = (
  { trigger, ownerTimeZone }: StoredTrigger,
  slot: Date,
  { agent, member }: Extract<Admitted, { readonly executor: "connected" }>
): Effect.Effect<Option.Option<ConnectedTriggerStart>> => {
  const { when } = trigger;
  return when._tag === "Message"
    ? Effect.succeedNone
    : Effect.map(scheduleZone(ownerTimeZone), (zone) =>
        Option.some<ConnectedTriggerStart>({
          cause: "schedule",
          draft: scheduleDraft(trigger, agent, {
            since: Either.getOrElse(previousSlot(when, zone, slot), () => slot),
            until: slot,
          }),
          fire: { source: null },
          runId: scheduleRunId(member.organizationId, trigger.id, slot),
          overlap: true,
        })
      );
};

export const startOf = (
  stored: StoredTrigger,
  fired: Fired,
  admitted: Admitted,
  retryAs?: AgentRunId
): Effect.Effect<Option.Option<TriggerStart>> =>
  admitted.executor === "native"
    ? nativeStart(stored, fired, admitted)
    : (fired._tag === "Due"
        ? dueStart(stored, fired.slot, admitted)
        : Effect.succeed(matchedStart(stored.trigger, fired, admitted))
      ).pipe(
        Effect.map(
          Option.map(
            (start): TriggerStart =>
              retryAs === undefined
                ? start
                : {
                    ...start,
                    thread: undefined,
                    cause: "retry",
                    runId: retryAs,
                    overlap: false,
                  }
          )
        )
      );
