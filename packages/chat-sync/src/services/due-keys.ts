import { Clock, Duration, Effect } from "effect";

export const makeDueKeys = (every: Duration.DurationInput) =>
  Effect.sync(() => {
    const everyMs = Duration.toMillis(every);
    const seen = new Map<string, number>();
    let prunedAt = Number.NEGATIVE_INFINITY;
    const prune = (now: number) => {
      if (now - prunedAt < everyMs) {
        return;
      }
      prunedAt = now;
      for (const [key, at] of seen) {
        if (now - at >= everyMs) {
          seen.delete(key);
        }
      }
    };
    return (key: string) =>
      Effect.map(Clock.currentTimeMillis, (now) => {
        prune(now);
        const at = seen.get(key);
        if (at !== undefined && now - at < everyMs) {
          return false;
        }
        seen.set(key, now);
        return true;
      });
  });
