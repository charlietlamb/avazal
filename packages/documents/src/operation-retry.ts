const BASE_RETRY_MS = 30_000;
const MAX_RETRY_MS = 300_000;

export const unknownRetryAt = (attempts: number, now: Date) =>
  new Date(
    now.getTime() +
      Math.min(
        MAX_RETRY_MS,
        BASE_RETRY_MS * 2 ** Math.min(Math.max(attempts - 1, 0), 4)
      )
  );
