import { retryEnqueueOrDie } from "@avazal/jobs/retry-enqueue";
import type {
  AdmitRefusal,
  Fired,
} from "@avazal/schema/ambient/triggers/fired";
import {
  type SkipReason,
  skipReasonOf,
} from "@avazal/schema/ambient/triggers/skip";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Context, Effect, Either, Layer, Option } from "effect";
import { AmbientQueue } from "../../ports/ambient-queue";
import {
  TriggerSkips,
  TriggerSkipsLive,
} from "../../repositories/trigger-skips";
import {
  type StoredTrigger,
  TriggerStore,
} from "../../repositories/trigger-store";
import { TriggerMatches } from "../trigger-matches";
import { TriggerNoticesLive } from "../trigger-notices";
import { TriggerPausesLive } from "./trigger-pauses";
import { TriggerRuns, TriggerRunsLive } from "./trigger-runs";
import { startOf } from "./trigger-starts";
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
    const skips = yield* TriggerSkips;

    const skip = (
      { organizationId, trigger }: StoredTrigger,
      fired: Fired,
      reason: SkipReason
    ) => skips.record(organizationId, trigger.id, reason, fired);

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
        yield* Option.match(skipReasonOf(decision.left), {
          onNone: () => Effect.void,
          onSome: (reason) => skip(stored, fired, reason),
        });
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
            DailyRunLimit: () => skip(stored, fired, "daily_limit"),
            HourlyRunLimit: () => skip(stored, fired, "hourly_limit"),
            ConnectionNotFound: () => skip(stored, fired, "key_broken"),
            RunOverlap: () =>
              Effect.logInfo("trigger run overlaps a run in progress").pipe(
                Effect.zipRight(skip(stored, fired, "overlap"))
              ),
            AgentRejected: (error) =>
              error.reason === "unauthorized"
                ? skip(stored, fired, "key_broken")
                : Effect.logWarning("trigger run was rejected").pipe(
                    Effect.annotateLogs({ reason: error.reason }),
                    Effect.zipRight(skip(stored, fired, "agent_rejected"))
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
  Layer.provide(TriggerSkipsLive),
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
