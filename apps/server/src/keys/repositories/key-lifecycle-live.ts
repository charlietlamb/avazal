import { createHash } from "node:crypto";
import {
  KeyRotation,
  KeyRotationLive,
  RotationTicket,
} from "@avazal/crypto/rotation/key-rotation";
import { parseKeyScope } from "@avazal/crypto/scopes/scope";
import { JobQueue, Outcome } from "@avazal/jobs";
import { Clock, Duration, Effect, Layer, Match, Schema } from "effect";
import { encodeKeyJob, type KeyJob, keyGroupOf } from "../jobs";
import { KeyLifecycle } from "../key-lifecycle";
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

    const enqueue = (job: KeyJob, deduplicationId: string) =>
      queue.send({
        groupId: keyGroupOf(job),
        deduplicationId,
        body: encodeKeyJob(job),
      });

    const rotateKey = (ticket: RotationTicket) =>
      Effect.gen(function* () {
        for (let batch = 0; batch < BATCHES_PER_RUN; batch += 1) {
          const step = yield* rotation.step(ticket, BATCH_ROWS);
          if (step._tag === "Waiting") {
            return Outcome.Defer(step.after);
          }
          if (step._tag === "Finished") {
            yield* Effect.logInfo("key rotation finished").pipe(
              Effect.annotateLogs({ outcome: step.outcome })
            );
            return Outcome.Done();
          }
        }
        return Outcome.Defer(CONTINUE_AFTER);
      }).pipe(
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
      const hour = Math.floor(now / Duration.toMillis(Duration.hours(1)));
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
  Layer.provide(KeyRotationLive(SealedTablesRegistry))
);
