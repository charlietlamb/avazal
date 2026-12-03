import {
  githubRunId,
  scheduleRunId,
  threadKey,
  triggerRunId,
} from "@avazal/agents/services/run-ids";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import type { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import {
  scheduleOf,
  type Trigger,
} from "@avazal/schema/ambient/triggers/trigger";
import { Effect, Either, Match, Option, Struct } from "effect";
import type { Admitted } from "../../domain/triggers/admit";
import { scheduleZone } from "../../domain/triggers/schedule";
import type { StoredTrigger } from "../../repositories/trigger-store";
import type { Matched } from "../trigger-matches";
import { githubDraft } from "./github-packet";
import { scheduleDraft, triggerDraft } from "./trigger-packet";
import type { TriggerStart } from "./trigger-runs";

const matchedStart = (
  trigger: Trigger,
  fired: Matched,
  { agent, member, thread }: Admitted
): Option.Option<TriggerStart> =>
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
  { agent, member }: Admitted
): Effect.Effect<Option.Option<TriggerStart>> => {
  const schedule = scheduleOf(trigger.when);
  return Option.isNone(schedule)
    ? Effect.succeedNone
    : Effect.map(scheduleZone(ownerTimeZone), (zone) =>
        Option.some<TriggerStart>({
          cause: "schedule",
          draft: scheduleDraft(trigger, agent, {
            since: Either.getOrElse(
              previousSlot(schedule.value, zone, slot),
              () => slot
            ),
            until: slot,
          }),
          fire: { source: null },
          runId: scheduleRunId(member.organizationId, trigger.id, slot),
          overlap: true,
        })
      );
};

const githubStart = (
  trigger: Trigger,
  event: GithubEvent,
  { agent, member }: Admitted
): Option.Option<TriggerStart> =>
  Option.some({
    cause: "message",
    draft: githubDraft(trigger, agent, event),
    fire: { source: null },
    runId: githubRunId(member.organizationId, trigger.id, event.deliveryId),
    overlap: false,
  });

const startFor = (
  stored: StoredTrigger,
  fired: Fired,
  admitted: Admitted
): Effect.Effect<Option.Option<TriggerStart>> =>
  Match.valueTags(fired, {
    Due: ({ slot }) => dueStart(stored, slot, admitted),
    Matched: (matched) =>
      Effect.succeed(matchedStart(stored.trigger, matched, admitted)),
    Github: ({ event }) =>
      Effect.succeed(githubStart(stored.trigger, event, admitted)),
  });

export const startOf = (
  stored: StoredTrigger,
  fired: Fired,
  admitted: Admitted,
  retryAs?: AgentRunId
): Effect.Effect<Option.Option<TriggerStart>> =>
  startFor(stored, fired, admitted).pipe(
    Effect.map(
      Option.map(
        (start): TriggerStart =>
          retryAs === undefined
            ? start
            : {
                ...Struct.omit(start, "thread"),
                cause: "retry",
                runId: retryAs,
                overlap: false,
              }
      )
    )
  );
