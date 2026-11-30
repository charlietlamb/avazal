import { Effect, Schedule } from "effect";

const ENQUEUE_RETRY = Schedule.exponential("100 millis").pipe(
  Schedule.jittered,
  Schedule.intersect(Schedule.recurs(3))
);

export const retryingEnqueue = <E, R>(
  enqueue: () => Effect.Effect<void, E, R>
) => Effect.suspend(enqueue).pipe(Effect.retry(ENQUEUE_RETRY));

export const retryEnqueue = <E, R>(
  what: string,
  enqueue: () => Effect.Effect<void, E, R>
) =>
  retryingEnqueue(enqueue).pipe(
    Effect.catchAllCause((cause) =>
      Effect.logError(`${what} not queued`, cause)
    )
  );
