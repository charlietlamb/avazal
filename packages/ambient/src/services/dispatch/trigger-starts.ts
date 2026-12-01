import { scheduleRunId, triggerRunId } from "@avazal/agents/services/run-ids";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Effect, Either, Option } from "effect";
import type { Admitted } from "../../domain/triggers/admit";
import { scheduleZone } from "../../domain/triggers/schedule";
import type { StoredTrigger } from "../../repositories/trigger-store";
import type { Matched } from "../trigger-matches";
import { scheduleDraft, triggerDraft } from "./trigger-packet";
import type { TriggerStart } from "./trigger-runs";

const matchedStart = (
  trigger: Trigger,
  fired: Matched,
  { agent, member, thread }: Admitted
): Option.Option<TriggerStart> =>
  Option.map(thread, ({ page, message }) => {
    const threadRootId = message.thread?.rootId ?? message.id;
    const item = fired.score?.item;
    return {
      cause: "message",
      draft: triggerDraft(trigger, agent, page, message, item),
      fire: {
        source: fired.conversationId,
        threadRootId,
        ...(item === undefined ? {} : { item: item.id }),
      },
      ...(fired.score === undefined ? {} : { score: fired.score }),
      runId: triggerRunId(
        member.organizationId,
        trigger.id,
        fired.conversationId,
        threadRootId
      ),
      overlap: false,
    };
  });

const dueStart = (
  { trigger, ownerTimeZone }: StoredTrigger,
  slot: Date,
  { agent, member }: Admitted
): Effect.Effect<Option.Option<TriggerStart>> => {
  const { when } = trigger;
  return when._tag === "Message"
    ? Effect.succeedNone
    : Effect.map(scheduleZone(ownerTimeZone), (zone) =>
        Option.some<TriggerStart>({
          cause: "schedule",
          draft: scheduleDraft(trigger, when, agent, {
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
  (fired._tag === "Due"
    ? dueStart(stored, fired.slot, admitted)
    : Effect.succeed(matchedStart(stored.trigger, fired, admitted))
  ).pipe(
    Effect.map(
      Option.map((start) =>
        retryAs === undefined
          ? start
          : {
              ...start,
              cause: "retry" as const,
              runId: retryAs,
              overlap: false,
            }
      )
    )
  );
