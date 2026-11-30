const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;
const SHED_STATUSES: ReadonlySet<number> = new Set([429, 503]);

export const backoffDelay = (
  attempt: number,
  random = Math.random(),
  retryAfterMs: number | null = null
) =>
  Math.max(
    Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt) * (0.5 + random / 2),
    retryAfterMs ?? 0
  );

export const retryAfterMs = (response: Response) => {
  const seconds = Number(response.headers.get("retry-after"));
  return SHED_STATUSES.has(response.status) && seconds > 0
    ? Math.min(seconds * 1000, MAX_DELAY_MS)
    : null;
};
