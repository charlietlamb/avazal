import { RunSettled, type Settled } from "@avazal/agents/ports/run-settled";
import { RouteRun, TrackRun } from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import {
  RunNotices,
  RunNoticesLive,
} from "@avazal/ambient/services/notices/run-notices";
import { TriggerBacklog } from "@avazal/ambient/services/trigger-backlog";
import { retryingEnqueue } from "@avazal/jobs/retry-enqueue";
import { Context, Effect, Layer, Option, Schema } from "effect";

interface SettledObserver {
  readonly settled: (settled: Settled) => Effect.Effect<void>;
}

export class TrackingOnSettled extends Context.Tag(
  "@avazal/server/TrackingOnSettled"
)<TrackingOnSettled, SettledObserver>() {}

export class RequesterNoticeOnSettled extends Context.Tag(
  "@avazal/server/RequesterNoticeOnSettled"
)<RequesterNoticeOnSettled, SettledObserver>() {}

export class RoutesOnSettled extends Context.Tag(
  "@avazal/server/RoutesOnSettled"
)<RoutesOnSettled, SettledObserver>() {}

const RequesterNoticeOnSettledLive = Layer.effect(
  RequesterNoticeOnSettled,
  Effect.map(RunNotices, (notices) => ({ settled: notices.settled }))
).pipe(Layer.provide(RunNoticesLive));

const trackRunOf = Schema.decodeUnknownOption(TrackRun);

const TrackingOnSettledLive = Layer.effect(
  TrackingOnSettled,
  Effect.map(AmbientQueue, (queue) => ({
    settled: ({ run, seq }: Settled) =>
      Option.match(
        trackRunOf({
          _tag: "TrackRun",
          organizationId: run.organizationId,
          runId: run.id,
          seq,
        }),
        {
          onNone: () => Effect.logWarning("run not trackable"),
          onSome: (job) =>
            Effect.orDie(retryingEnqueue(() => queue.enqueue([job]))),
        }
      ),
  }))
);

const routeRunOf = Schema.decodeUnknownOption(RouteRun);

export const RoutesOnSettledLive = Layer.effect(
  RoutesOnSettled,
  Effect.map(TriggerBacklog, (backlog) => ({
    settled: ({ run, seq, outcome }: Settled) =>
      run.triggerId === null || outcome !== "finished"
        ? Effect.void
        : Option.match(
            routeRunOf({
              _tag: "RouteRun",
              organizationId: run.organizationId,
              runId: run.id,
              seq,
            }),
            {
              onNone: () => Effect.logWarning("run not routable"),
              onSome: (job) => Effect.orDie(backlog.enqueue([job])),
            }
          ),
  }))
);

export const SettledObserversLive = Layer.mergeAll(
  TrackingOnSettledLive,
  RequesterNoticeOnSettledLive,
  RoutesOnSettledLive
);

export const RunSettledLive = Layer.effect(
  RunSettled,
  Effect.gen(function* () {
    const observers = [
      { name: "tracking", observer: yield* TrackingOnSettled },
      { name: "requester-notice", observer: yield* RequesterNoticeOnSettled },
      { name: "routes", observer: yield* RoutesOnSettled },
    ];
    return RunSettled.of({
      settled: (settled) =>
        Effect.forEach(
          observers,
          ({ name, observer }) =>
            observer.settled(settled).pipe(
              Effect.catchAllCause((cause) =>
                Effect.logError("run settled observer failed", cause)
              ),
              Effect.annotateLogs({ observer: name })
            ),
          { discard: true }
        ).pipe(
          Effect.annotateLogs({
            runId: settled.run.id,
            seq: settled.seq,
            outcome: settled.outcome,
          }),
          Effect.withSpan("RunSettled.settled")
        ),
    });
  })
);
