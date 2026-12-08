import { Deferred, Effect } from "effect";

export const makeSharedResult = <A, E, R = never>() => {
  const running = new Map<string, Deferred.Deferred<A, E>>();
  return (key: string, compute: Effect.Effect<A, E, R>) =>
    Effect.suspend(() => {
      const known = running.get(key);
      if (known) {
        return Deferred.await(known);
      }
      return Effect.flatMap(Deferred.make<A, E>(), (done) => {
        running.set(key, done);
        return Effect.zipRight(
          Effect.forkDaemon(
            Effect.ensuring(
              Effect.flatMap(Effect.exit(compute), (exit) =>
                Deferred.done(done, exit)
              ),
              Effect.sync(() => running.delete(key))
            )
          ),
          Deferred.await(done)
        );
      });
    });
};
