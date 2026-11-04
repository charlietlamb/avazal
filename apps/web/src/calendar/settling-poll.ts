const SETTLING_POLL_MS = 1000;
const MAX_SETTLING_POLL_MS = 30_000;
const MAX_DOUBLINGS = 5;

export const settlingPollMs = (polls: number) =>
  Math.min(
    SETTLING_POLL_MS * 2 ** Math.min(Math.max(polls - 1, 0), MAX_DOUBLINGS),
    MAX_SETTLING_POLL_MS
  );
