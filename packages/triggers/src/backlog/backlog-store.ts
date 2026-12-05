import type { Effect } from "effect";

export interface BacklogWindow {
  readonly from: Date;
  readonly to: Date;
}

export interface BacklogLease {
  readonly token: string;
  readonly until: Date;
}

export interface BacklogStoreShape<Job, E = never> {
  readonly queued: (
    jobs: readonly Job[],
    lease?: BacklogLease
  ) => Effect.Effect<void>;
  readonly unqueued: (
    window: BacklogWindow,
    limit: number,
    lease: BacklogLease
  ) => Effect.Effect<readonly Job[], E>;
}
