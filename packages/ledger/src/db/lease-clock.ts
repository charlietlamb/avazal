import { Clock, Duration, Effect, Random } from "effect";

export const now = Effect.map(
  Clock.currentTimeMillis,
  (millis) => new Date(millis)
);

export const later = (at: Date, by: Duration.DurationInput) =>
  new Date(at.getTime() + Duration.toMillis(by));

export const leaseToken = Effect.map(Random.next, (value) =>
  value.toString(36).slice(2).padEnd(12, "0")
);

export const holdLease = (lease: Duration.DurationInput, maxAttempts: number) =>
  Effect.gen(function* () {
    const at = yield* now;
    return {
      now: at,
      until: later(at, lease),
      token: yield* leaseToken,
      maxAttempts,
    };
  });
