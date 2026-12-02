import { Clock, Duration, Effect, Exit, Fiber, Ref } from "effect";

type Loading<A, E> = Fiber.RuntimeFiber<Exit.Exit<A, E>>;

type Entry<A, E> =
  | {
      readonly _tag: "Loaded";
      readonly at: number;
      readonly loading: Loading<A, E> | null;
      readonly value: A;
    }
  | { readonly _tag: "Loading"; readonly loading: Loading<A, E> };

const served = <A, E>(entry: Entry<A, E>): Effect.Effect<A, E> =>
  entry._tag === "Loaded"
    ? Effect.succeed(entry.value)
    : Effect.flatten(Fiber.join(entry.loading));

export const makeStaleWhileRevalidate = <A, E>(fresh: Duration.DurationInput) =>
  Effect.gen(function* () {
    const freshMillis = Duration.toMillis(fresh);
    const entries = yield* Ref.make(new Map<string, Entry<A, E>>());
    const locked = (yield* Effect.makeSemaphore(1)).withPermits(1);

    const settled = (
      held: Entry<A, E> | undefined,
      exit: Exit.Exit<A, E>,
      now: number
    ): Entry<A, E> | null => {
      if (Exit.isSuccess(exit)) {
        return { _tag: "Loaded", at: now, loading: null, value: exit.value };
      }
      return held?._tag === "Loaded" ? { ...held, loading: null } : null;
    };

    const settle = (key: string, exit: Exit.Exit<A, E>) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.update(entries, (all) => {
          const next = new Map(all);
          const entry = settled(all.get(key), exit, now);
          if (entry === null) {
            next.delete(key);
          } else {
            next.set(key, entry);
          }
          return next;
        })
      ).pipe(locked);

    const isCurrent = (entry: Entry<A, E>, now: number) =>
      entry.loading !== null ||
      (entry._tag === "Loaded" && now - entry.at < freshMillis);

    const entryFor = (key: string, lookup: Effect.Effect<A, E>) =>
      Effect.gen(function* () {
        const held = (yield* Ref.get(entries)).get(key);
        if (
          held !== undefined &&
          isCurrent(held, yield* Clock.currentTimeMillis)
        ) {
          return held;
        }
        const loading = yield* lookup.pipe(
          Effect.exit,
          Effect.tap((exit) => settle(key, exit)),
          Effect.forkDaemon
        );
        const entry: Entry<A, E> =
          held?._tag === "Loaded"
            ? { ...held, loading }
            : { _tag: "Loading", loading };
        yield* Ref.update(entries, (all) => new Map(all).set(key, entry));
        return entry;
      }).pipe(locked);

    const get = (key: string, lookup: Effect.Effect<A, E>) =>
      Effect.flatMap(entryFor(key, lookup), served);

    return { get };
  });
