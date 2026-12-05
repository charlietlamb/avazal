import { Array as Arr, Clock, Duration, Effect } from "effect";
import type { BacklogQueueShape } from "./backlog-queue";
import type { BacklogLease, BacklogStoreShape } from "./backlog-store";

export const REQUEUE_WINDOW = Duration.hours(24);
export const REQUEUE_GRACE = Duration.minutes(2);
export const REQUEUE_CHUNK = 100;
const REQUEUE_LEASE = Duration.minutes(2);

export interface TriggerBacklogShape<Job, E> {
  readonly enqueue: (jobs: readonly Job[]) => Effect.Effect<void, E>;
  readonly requeue: Effect.Effect<number, E>;
}

const leaseAt = (now: number) =>
  Effect.sync(
    (): BacklogLease => ({
      token: crypto.randomUUID(),
      until: new Date(now + Duration.toMillis(REQUEUE_LEASE)),
    })
  );

export const makeTriggerBacklog = <Job, E, StoreE = never>(
  queue: BacklogQueueShape<Job, E>,
  store: BacklogStoreShape<Job, StoreE>
): TriggerBacklogShape<Job, E | StoreE> => {
  const send = (jobs: readonly Job[], lease?: BacklogLease) =>
    queue
      .enqueue(jobs)
      .pipe(
        Effect.zipRight(store.queued(jobs, lease)),
        Effect.withSpan("TriggerBacklog.enqueue")
      );

  const requeue = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const lease = yield* leaseAt(now);
    const pending = yield* store.unqueued(
      {
        from: new Date(now - Duration.toMillis(REQUEUE_WINDOW)),
        to: new Date(now - Duration.toMillis(REQUEUE_GRACE)),
      },
      REQUEUE_CHUNK,
      lease
    );
    if (Arr.isNonEmptyReadonlyArray(pending)) {
      yield* send(pending, lease);
    }
    return pending.length;
  }).pipe(Effect.withSpan("TriggerBacklog.requeue"));

  return { enqueue: (jobs) => send(jobs), requeue };
};
