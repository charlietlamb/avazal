import type { Effect } from "effect";

export interface BacklogQueueShape<Job, E> {
  readonly enqueue: (jobs: readonly Job[]) => Effect.Effect<void, E>;
}
