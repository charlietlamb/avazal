import type { JobQueueError } from "@avazal/jobs";
import { retryingEnqueue } from "@avazal/jobs/retry-enqueue";
import { Array as Arr, Clock, Context, Duration, Effect, Layer } from "effect";
import { AmbientQueue } from "../ports/ambient-queue";
import {
  type Backlogged,
  TriggerBacklogStore,
} from "../repositories/trigger-backlog";

export const REQUEUE_WINDOW = Duration.hours(24);
export const REQUEUE_GRACE = Duration.minutes(2);
export const REQUEUE_CHUNK = 100;

export interface TriggerBacklogShape {
  readonly enqueue: (
    jobs: readonly Backlogged[]
  ) => Effect.Effect<void, JobQueueError>;
  readonly requeue: Effect.Effect<number, JobQueueError>;
}

export class TriggerBacklog extends Context.Tag(
  "@avazal/ambient/TriggerBacklog"
)<TriggerBacklog, TriggerBacklogShape>() {}

export const TriggerBacklogLive = Layer.effect(
  TriggerBacklog,
  Effect.gen(function* () {
    const store = yield* TriggerBacklogStore;
    const queue = yield* AmbientQueue;

    const enqueue = (jobs: readonly Backlogged[]) =>
      retryingEnqueue(() => queue.enqueue(jobs)).pipe(
        Effect.zipRight(store.queued(jobs)),
        Effect.withSpan("TriggerBacklog.enqueue")
      );

    const requeue = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const pending = yield* store.unqueued(
        {
          from: new Date(now - Duration.toMillis(REQUEUE_WINDOW)),
          to: new Date(now - Duration.toMillis(REQUEUE_GRACE)),
        },
        REQUEUE_CHUNK
      );
      if (Arr.isNonEmptyReadonlyArray(pending)) {
        yield* enqueue(pending);
      }
      return pending.length;
    }).pipe(Effect.withSpan("TriggerBacklog.requeue"));

    return TriggerBacklog.of({ enqueue, requeue });
  })
);
