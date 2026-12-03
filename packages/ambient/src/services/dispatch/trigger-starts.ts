import {
  githubRunId,
  githubSubjectKey,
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
import { nativeStart } from "../native/native-start";
import type { Matched } from "../trigger-matches";
import { githubDraft, githubFollowUp } from "./github-packet";
import { followUpText, scheduleDraft, triggerDraft } from "./trigger-packet";
import type { ConnectedTriggerStart, TriggerStart } from "./trigger-runs";

type ConnectedAdmission = Extract<Admitted, { readonly executor: "connected" }>;

const matchedStart = (
  trigger: Trigger,
  fired: Matched,
  { agent, member, thread }: ConnectedAdmission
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
      followUp: {
        key: `${fired.conversationId}:${message.id}`,
        text: followUpText(page, message),
      },
      overlap: false,
    };
  });

const dueStart = (
  { trigger, ownerTimeZone }: StoredTrigger,
  slot: Date,
  { agent, member }: ConnectedAdmission
): Effect.Effect<Option.Option<ConnectedTriggerStart>> => {
  const schedule = scheduleOf(trigger.when);
  return Option.isNone(schedule)
    ? Effect.succeedNone
    : Effect.map(scheduleZone(ownerTimeZone), (zone) =>
        Option.some<ConnectedTriggerStart>({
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
  { agent, member }: ConnectedAdmission
): Option.Option<ConnectedTriggerStart> =>
  Option.some({
    cause: "message",
    draft: githubDraft(trigger, agent, event),
    fire: { source: null },
    followUp: { key: event.deliveryId, text: githubFollowUp(event) },
    runId: githubRunId(member.organizationId, trigger.id, event.deliveryId),
    overlap: false,
    thread: githubSubjectKey(
      member.organizationId,
      event.repositoryId,
      event.number
    ),
  });

const startFor = (
  stored: StoredTrigger,
  fired: Fired,
  admitted: ConnectedAdmission
): Effect.Effect<Option.Option<ConnectedTriggerStart>> =>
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
  admitted.executor === "native"
    ? nativeStart(stored, fired, admitted)
    : startFor(stored, fired, admitted).pipe(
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
