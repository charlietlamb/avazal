import { Clock, Duration, Effect, Ref } from "effect";

export const makeDueKeys = (every: Duration.DurationInput) =>
  Effect.map(Ref.make(new Map<string, number>()), (last) => {
    const everyMs = Duration.toMillis(every);
    return (key: string) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(last, (seen) => {
          const at = seen.get(key);
          if (at !== undefined && now - at < everyMs) {
            return [false, seen] as const;
          }
          const kept = new Map(
            [...seen].filter(([, time]) => now - time < everyMs)
          );
          return [true, kept.set(key, now)] as const;
        })
      );
  });
