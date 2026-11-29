import { scheduleRunId, triggerRunId } from "@avazal/agents/services/run-ids";
import { retryEnqueueOrDie } from "@avazal/jobs/retry-enqueue";
import type {
  AdmitRefusal,
  Fired,
} from "@avazal/schema/ambient/triggers/fired";
import { previousSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Context, Effect, Either, Layer, Option } from "effect";
import type { Admitted } from "../../domain/triggers/admit";
import { scheduleZone } from "../../domain/triggers/schedule";
import { AmbientQueue } from "../../ports/ambient-queue";
import {
  type StoredTrigger,
  TriggerStore,
} from "../../repositories/trigger-store";
import { type Matched, TriggerMatches } from "../trigger-matches";
import { TriggerNoticesLive } from "../trigger-notices";
import { scheduleDraft, triggerDraft } from "./trigger-packet";
import { TriggerPausesLive } from "./trigger-pauses";
import {
  TriggerRuns,
  TriggerRunsLive,
  type TriggerStart,
} from "./trigger-runs";
import { TriggerTryLive } from "./trigger-try";

export interface TriggerDispatchShape {
  readonly fire: (triggerId: TriggerId, fired: Fired) => Effect.Effect<void>;
}

export class TriggerDispatch extends Context.Tag(
  "@avazal/ambient/TriggerDispatch"
)<TriggerDispatch, TriggerDispatchShape>() {}

const refused = (refusal: AdmitRefusal) =>
  Effect.logInfo("trigger fire refused").pipe(
    Effect.annotateLogs({ reason: refusal._tag })
  );

export const TriggerDispatchLive = Layer.effect(
  TriggerDispatch,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const runs = yield* TriggerRuns;

    const matchedStart = (
      trigger: Trigger,
      fired: Matched,
      { agent, member, thread }: Admitted
    ): Option.Option<TriggerStart> =>
      Option.map(thread, ({ page, message }) => {
        const threadRootId = message.thread?.rootId ?? message.id;
        return {
          draft: triggerDraft(trigger, agent, page, message),
          fire: { source: fired.conversationId, threadRootId },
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
            Option.some({
              draft: scheduleDraft(trigger, when, agent, {
                since: Either.getOrElse(
                  previousSlot(when, zone, slot),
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

    const startOf = (
      stored: StoredTrigger,
      fired: Fired,
      admitted: Admitted
    ): Effect.Effect<Option.Option<TriggerStart>> =>
      fired._tag === "Due"
        ? dueStart(stored, fired.slot, admitted)
        : Effect.succeed(matchedStart(stored.trigger, fired, admitted));

    const fire = Effect.fn("TriggerDispatch.fire")(function* (
      triggerId: TriggerId,
      fired: Fired
    ) {
      const found = yield* store.load(triggerId);
      if (Option.isNone(found)) {
        return yield* refused({ _tag: "Gone" });
      }
      const stored = found.value;
      const decision = yield* runs.admit(stored, fired);
      if (Either.isLeft(decision)) {
        return yield* refused(decision.left);
      }
      const admitted = decision.right;
      const run = yield* startOf(stored, fired, admitted);
      if (Option.isNone(run)) {
        return yield* Effect.logWarning("trigger slot has no run yet");
      }
      yield* runs
        .launch(
          stored.trigger,
          admitted.member,
          stored.ownerTimeZone,
          run.value
        )
        .pipe(
          Effect.asVoid,
          Effect.catchTags({
            DailyRunLimit: () => Effect.void,
            ConnectionNotFound: () => Effect.void,
            RunOverlap: () =>
              Effect.logInfo("trigger run overlaps a run in progress"),
            AgentRejected: (error) =>
              error.reason === "unauthorized"
                ? Effect.void
                : Effect.logWarning("trigger run was rejected").pipe(
                    Effect.annotateLogs({ reason: error.reason })
                  ),
          })
        );
    });

    return TriggerDispatch.of({
      fire: (triggerId, fired) =>
        fire(triggerId, fired).pipe(
          Effect.annotateLogs({
            triggerId,
            ...(fired._tag === "Matched"
              ? {
                  conversationId: fired.conversationId,
                  messageId: fired.messageId,
                }
              : { slot: fired.slot.toISOString() }),
          })
        ),
    });
  })
);

export const TriggerMatchesQueued = Layer.effect(
  TriggerMatches,
  Effect.map(AmbientQueue, (queue) =>
    TriggerMatches.of({
      onMatch: ({ trigger, ...matched }) =>
        retryEnqueueOrDie("trigger fire", () =>
          queue.enqueue([
            {
              _tag: "FireTrigger",
              triggerId: trigger.id,
              fired: { _tag: "Matched", ...matched },
            },
          ])
        ),
    })
  )
);

export const TriggerDispatchRuns = TriggerDispatchLive.pipe(
  Layer.provide(TriggerRunsLive),
  Layer.provide(TriggerPausesLive)
);

export const TriggerMatchesLive = Layer.merge(
  TriggerMatchesQueued,
  TriggerDispatchRuns.pipe(Layer.provide(TriggerNoticesLive))
);

export const TriggerTryStored = TriggerTryLive.pipe(
  Layer.provide(TriggerRunsLive),
  Layer.provide(TriggerPausesLive),
  Layer.provide(TriggerNoticesLive)
);
