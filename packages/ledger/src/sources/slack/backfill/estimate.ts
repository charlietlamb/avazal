import { Duration } from "effect";

const ASSUMED_POSTS_PER_DAY = 300;
const ASSUMED_THREADS_PER_DAY = 40;

export interface BackfillEstimate {
  readonly historyCalls: number;
  readonly minutes: number;
  readonly repliesCalls: number;
}

export const estimateBackfill = (
  days: number,
  limits: {
    readonly historyPageSize: number;
    readonly historySpacing: Duration.Duration;
  },
  traffic = {
    postsPerDay: ASSUMED_POSTS_PER_DAY,
    threadsPerDay: ASSUMED_THREADS_PER_DAY,
  }
): BackfillEstimate => {
  const historyCalls = Math.ceil(
    (days * traffic.postsPerDay) / limits.historyPageSize
  );
  const repliesCalls = days * traffic.threadsPerDay;
  const slowest = Math.max(historyCalls, repliesCalls);
  return {
    historyCalls,
    repliesCalls,
    minutes: Math.ceil(
      (slowest * Duration.toMillis(limits.historySpacing)) / 60_000
    ),
  };
};
