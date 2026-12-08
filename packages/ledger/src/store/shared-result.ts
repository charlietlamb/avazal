import { Effect } from "effect";

export const makeSharedResult = <A, E, R = never>() => {
  const running = new Map<string, Effect.Effect<A, E, R>>();
  return (key: string, compute: Effect.Effect<A, E, R>) =>
    Effect.suspend(() => {
      const known = running.get(key);
      if (known) {
        return known;
      }
      return Effect.flatMap(Effect.cached(compute), (shared) => {
        running.set(key, shared);
        return Effect.ensuring(
          shared,
          Effect.sync(() => running.delete(key))
        );
      });
    });
};
