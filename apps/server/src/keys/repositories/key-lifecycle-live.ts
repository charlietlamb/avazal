import { createHash } from "node:crypto";
import {
  KeyRotation,
  KeyRotationLive,
  RotationTicket,
} from "@avazal/crypto/rotation/key-rotation";
import { parseKeyScope } from "@avazal/crypto/scopes/scope";
import { JobQueue, Outcome } from "@avazal/jobs";
import { Clock, Duration, Effect, Layer, Match, Schema } from "effect";
import { INTERVALS } from "@/worker/intervals";
import { encodeKeyJob, type KeyJob, keyGroupOf } from "../jobs";
import { KeyLifecycle } from "../key-lifecycle";
import { ScopePurge, ScopePurgeLive } from "./scope-purge";
import { SealedTablesRegistry } from "./sealed-registry";

const BATCH_ROWS = 200;
const BATCHES_PER_RUN = 50;
const CONTINUE_AFTER = Duration.seconds(1);
const RETRY_UNAVAILABLE = Duration.minutes(1);
const STALE_AFTER = Duration.hours(1);

const decodeTicket = Schema.decodeUnknown(RotationTicket);

const KeyLifecycleImplLive = Layer.effect(
  KeyLifecycle,
  Effect.gen(function* () {
    const rotation = yield* KeyRotation;
    const queue = yield* JobQueue;
    const purge = yield* ScopePurge;

    const enqueue = (job: KeyJob, deduplicationId: string) =>
      queue.send({
        groupId: keyGroupOf(job),
        deduplicationId,
        body: encodeKeyJob(job),
      });

    const rotateKey = (ticket: RotationTicket) =>
      rotation.step(ticket, BATCH_ROWS).pipe(
        Effect.repeat({
          times: BATCHES_PER_RUN - 1,
          while: (step) => step._tag === "Resealed",
        }),
        Effect.flatMap(
          Match.valueTags({
            Resealed: () => Effect.succeed(Outcome.Defer(CONTINUE_AFTER)),
            Waiting: ({ after }) => Effect.succeed(Outcome.Defer(after)),
            Finished: ({ outcome }) =>
              Effect.logInfo("key rotation finished").pipe(
                Effect.annotateLogs({ outcome }),
                Effect.as(Outcome.Done())
              ),
          })
        ),
        Effect.catchTag("KeyUnavailable", (error) =>
          Effect.logWarning("key rotation waits for KMS").pipe(
            Effect.annotateLogs({ reason: error.reason }),
            Effect.as(Outcome.Defer(RETRY_UNAVAILABLE))
          )
        ),
        Effect.annotateLogs({ scope: ticket.scope, keyId: ticket.keyId })
      );

    const sweep = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const stale = yield* rotation.pending(
        new Date(now - Duration.toMillis(STALE_AFTER))
      );
      const hour = Math.floor(now / Duration.toMillis(INTERVALS.keySweep));
      yield* Effect.forEach(
        stale,
        (ticket) =>
          enqueue(
            { _tag: "RotateScopeKey", ...ticket },
            `${ticket.keyId}:${hour}`
          ),
        { discard: true }
      );
      yield* Effect.logInfo("key sweep enqueued rotations").pipe(
        Effect.annotateLogs({ keys: stale.length })
      );
      return Outcome.Done();
    }).pipe(
      Effect.catchTag("JobQueueError", (error) =>
        Effect.logWarning("key sweep enqueue failed").pipe(
          Effect.annotateLogs({ reason: error.reason }),
          Effect.as(Outcome.Defer(RETRY_UNAVAILABLE))
        )
      )
    );

    const handle = (job: KeyJob) =>
      Match.valueTags(job, {
        PurgeDestroyedScopes: () => purge.sweep,
        PurgeScope: ({ scope }) => purge.run(scope),
        RotateScopeKey: (payload) =>
          decodeTicket(payload).pipe(
            Effect.matchEffect({
              onFailure: () =>
                Effect.logWarning("key rotation job is malformed").pipe(
                  Effect.as(Outcome.Done())
                ),
              onSuccess: rotateKey,
            })
          ),
        SweepKeys: () => sweep,
      }).pipe(Effect.withSpan("KeyLifecycle.handle"));

    const rotate = (scope: string) =>
      Effect.gen(function* () {
        const ticket = yield* rotation.start(parseKeyScope(scope));
        yield* enqueue({ _tag: "RotateScopeKey", ...ticket }, ticket.keyId);
        yield* Effect.logInfo("key rotation started").pipe(
          Effect.annotateLogs({ keyId: ticket.keyId })
        );
      }).pipe(
        Effect.orDie,
        Effect.withSpan("KeyLifecycle.rotate"),
        Effect.annotateLogs({ scope })
      );

    return KeyLifecycle.of({
      handle,
      rotate,
      enqueue: (job) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          enqueue(
            job,
            createHash("sha256")
              .update(`${encodeKeyJob(job)}:${now}`)
              .digest("hex")
          )
        ).pipe(Effect.withSpan("KeyLifecycle.enqueue")),
    });
  })
);

export const KeyLifecycleLive = KeyLifecycleImplLive.pipe(
  Layer.provide(KeyRotationLive(SealedTablesRegistry)),
  Layer.provide(ScopePurgeLive)
);
