import { Clock, Duration, Effect, Option, Schedule } from "effect";

/* Retry-After is either delay-seconds or an HTTP date. */
export const parseRetryAfter = (
  header: string | undefined,
  now: number
): Option.Option<Duration.Duration> => {
  if (header === undefined || header.trim() === "") {
    return Option.none();
  }
  const seconds = Number(header);
  if (Number.isFinite(seconds)) {
    return seconds >= 0
      ? Option.some(Duration.seconds(seconds))
      : Option.none();
  }
  const at = Date.parse(header);
  return Number.isNaN(at)
    ? Option.none()
    : Option.some(Duration.millis(Math.max(0, at - now)));
};

export const retryAfter = (
  header: string | undefined,
  fallback: Duration.Duration
) =>
  Effect.map(Clock.currentTimeMillis, (now) =>
    Option.getOrElse(parseRetryAfter(header, now), () => fallback)
  );

export const transientBackoff = (retries: number) =>
  Schedule.exponential("200 millis").pipe(
    Schedule.jittered,
    Schedule.intersect(Schedule.recurs(retries))
  );
