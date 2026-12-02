import { retryEnqueueOrDie } from "@avazal/jobs/retry-enqueue";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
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
import type { Admitted } from "../../domain/triggers/admit";
import { isTrivial } from "../../domain/triggers/trivial";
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
import {
  TriggerRuns,
  TriggerRunsLive,
  type TriggerStart,
} from "./trigger-runs";
import { startOf } from "./trigger-starts";
import { TriggerTryLive } from "./trigger-try";

export interface TriggerDispatchShape {
  readonly fire: (
    triggerId: TriggerId,
    fired: Fired,
    nativeRevision?: number
  ) => Effect.Effect<boolean>;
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
      fired: Fired,
      nativeRevision: number | undefined
    ) {
      const found = yield* store.load(triggerId);
      if (Option.isNone(found)) {
        yield* refused({ _tag: "Gone" });
        return false;
      }
      const stored = found.value;
      const agent = stored.trigger.agent;
      const native = agent?._tag === "Avazal" && agent.slack !== undefined;
      if (
        native !== (nativeRevision !== undefined) ||
        (native && stored.revision !== nativeRevision)
      ) {
        yield* refused({ _tag: "Off" });
        return false;
      }
      const decision = yield* runs.admit(stored, fired);
      if (Either.isLeft(decision)) {
        yield* Option.match(skipReasonOf(decision.left), {
          onNone: () => Effect.void,
          onSome: (reason) => skip(stored, fired, reason),
        });
        yield* refused(decision.left);
        return !(
          native &&
          fired._tag === "Due" &&
          (decision.left._tag === "FeatureOff" || decision.left._tag === "Off")
        );
      }
      const admitted = decision.right;
      if (Option.exists(admitted.thread, ({ message }) => isTrivial(message))) {
        yield* skip(stored, fired, "trivial");
        return true;
      }
      const run = yield* startOf(stored, fired, admitted);
      if (Option.isNone(run)) {
        yield* Effect.logWarning("trigger slot has no run yet");
        return false;
      }
      if (admitted.executor === "native") {
        return yield* launchNative(stored, fired, admitted, run.value);
      }
      yield* launch(stored, fired, admitted, run.value, true);
      return true;
    });

    const launchNative = (
      stored: StoredTrigger,
      fired: Fired,
      admitted: Admitted,
      start: TriggerStart
    ) =>
      runs
        .launch(stored.trigger, admitted.member, stored.ownerTimeZone, start)
        .pipe(
          Effect.as(true),
          Effect.catchTags({
            NativeRuleChanged: () => Effect.succeed(false),
            RunOverlap: () => Effect.succeed(false),
            AgentRejected: () => Effect.succeed(false),
            ConnectionNotFound: () => Effect.succeed(false),
            DailyRunLimit: () =>
              skip(stored, fired, "daily_limit").pipe(Effect.as(true)),
            HourlyRunLimit: () =>
              skip(stored, fired, "hourly_limit").pipe(Effect.as(true)),
          })
        );

    const overlapped = (stored: StoredTrigger, fired: Fired) =>
      Effect.logInfo("trigger run overlaps a run in progress").pipe(
        Effect.zipRight(skip(stored, fired, "overlap"))
      );

    const forward = (
      stored: StoredTrigger,
      fired: Fired,
      admitted: Admitted,
      start: TriggerStart,
      runId: AgentRunId,
      relaunch: boolean
    ) =>
      Option.match(admitted.thread, {
        onNone: () => overlapped(stored, fired),
        onSome: (thread) =>
          runs.forward(admitted.member, runId, thread).pipe(
            Effect.zipRight(
              Effect.logInfo(
                "trigger reply forwarded to its thread's run"
              ).pipe(Effect.annotateLogs({ runId }))
            ),
            Effect.catchTag("RunFinished", () =>
              relaunch
                ? launch(stored, fired, admitted, start, false)
                : overlapped(stored, fired)
            ),
            Effect.catchAll((error) =>
              Effect.logWarning("trigger reply couldn't reach its run").pipe(
                Effect.annotateLogs({ runId, reason: error.message }),
                Effect.zipRight(overlapped(stored, fired))
              )
            )
          ),
      });

    const launch = (
      stored: StoredTrigger,
      fired: Fired,
      admitted: Admitted,
      start: TriggerStart,
      relaunch: boolean
    ): Effect.Effect<void> =>
      runs
        .launch(stored.trigger, admitted.member, stored.ownerTimeZone, start)
        .pipe(
          Effect.asVoid,
          Effect.catchTags({
            NativeRuleChanged: () => Effect.void,
            DailyRunLimit: () => skip(stored, fired, "daily_limit"),
            HourlyRunLimit: () => skip(stored, fired, "hourly_limit"),
            ConnectionNotFound: () => skip(stored, fired, "key_broken"),
            RunOverlap: ({ runId }) => {
              if (runId === start.runId) {
                return Effect.logInfo("trigger fire already started its run");
              }
              return runId === undefined
                ? overlapped(stored, fired)
                : forward(stored, fired, admitted, start, runId, relaunch);
            },
            AgentRejected: (error) =>
              error.reason === "unauthorized"
                ? skip(stored, fired, "key_broken")
                : Effect.logWarning("trigger run was rejected").pipe(
                    Effect.annotateLogs({ reason: error.reason }),
                    Effect.zipRight(skip(stored, fired, "agent_rejected"))
                  ),
          })
        );

    return TriggerDispatch.of({
      fire: (triggerId, fired, nativeRevision) =>
        fire(triggerId, fired, nativeRevision).pipe(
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
