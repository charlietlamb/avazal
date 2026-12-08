import { type Duration, Effect } from "effect";

export const makeSharedResult = <A, E>(ttl: Duration.DurationInput) => {
  const entries = new Map<string, Effect.Effect<A, E>>();
  const forget = (key: string) => Effect.sync(() => entries.delete(key));
  return <R>(key: string, compute: Effect.Effect<A, E, R>) =>
    Effect.suspend(() => {
      const known = entries.get(key);
      if (known) {
        return known;
      }
      return Effect.flatMap(Effect.cachedWithTTL(compute, ttl), (shared) => {
        entries.set(key, shared);
        return Effect.zipLeft(
          Effect.tapError(shared, () => forget(key)),
          Effect.forkDaemon(Effect.delay(forget(key), ttl))
        );
      });
    });
};
