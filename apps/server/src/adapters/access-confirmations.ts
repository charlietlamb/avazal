import { Clock, Deferred, Duration, Effect, Option, type Scope } from "effect";

const STALE = Duration.days(7);

export interface ConfirmationStore<K> {
  readonly confirm: (key: K, at: Date) => Effect.Effect<void>;
  readonly confirmedAt: (key: K) => Effect.Effect<Option.Option<Date>>;
  readonly forget: (key: K) => Effect.Effect<void>;
}

export const accessConfirmations = <K, E>(
  store: ConfirmationStore<K>,
  busy: (error: E) => boolean,
  fresh: Duration.Duration,
  scope: Scope.Scope
) => {
  const age = (key: K) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const at = yield* store.confirmedAt(key);
      return Option.map(at, (time) => now - time.getTime());
    });
  const within = (key: K, limit: Duration.Duration) =>
    age(key).pipe(
      Effect.map(Option.exists((ms) => ms < Duration.toMillis(limit)))
    );
  const confirm = (key: K) =>
    Clock.currentTimeMillis.pipe(
      Effect.flatMap((now) => store.confirm(key, new Date(now)))
    );
  const rechecking = new Map<string, Deferred.Deferred<void, E>>();
  const checking = Effect.unsafeMakeSemaphore(8);
  const recheck = <R>(
    key: K,
    live: Effect.Effect<void, E, R>,
    background: boolean
  ) =>
    Effect.uninterruptibleMask((restore) =>
      Effect.gen(function* () {
        const id = JSON.stringify(key);
        let pending = rechecking.get(id);
        if (pending === undefined) {
          const completion = yield* Deferred.make<void, E>();
          pending = completion;
          rechecking.set(id, completion);
          yield* live.pipe(
            checking.withPermits(1),
            Effect.interruptible,
            Effect.exit,
            Effect.flatMap((exit) => Deferred.done(completion, exit)),
            Effect.ensuring(Effect.sync(() => rechecking.delete(id))),
            Effect.forkIn(scope)
          );
        }
        if (!background) {
          yield* restore(Deferred.await(pending));
        }
      })
    );
  return <R>(key: K, check: Effect.Effect<void, E, R>, revalidate = false) =>
    Effect.gen(function* () {
      const confirmed = yield* age(key);
      if (Option.exists(confirmed, (ms) => ms < Duration.toMillis(fresh))) {
        return yield* Effect.annotateCurrentSpan(
          "access.path",
          "fresh_confirmation"
        );
      }
      const live = check.pipe(
        Effect.tap(() => confirm(key)),
        Effect.catchIf(busy, (error) =>
          within(key, STALE).pipe(
            Effect.filterOrFail(
              (stillConfirmed) => stillConfirmed,
              () => error
            ),
            Effect.asVoid
          )
        ),
        Effect.tapError((error) =>
          busy(error) ? Effect.void : store.forget(key)
        )
      );
      const background =
        revalidate &&
        Option.exists(confirmed, (ms) => ms < Duration.toMillis(STALE));
      yield* Effect.annotateCurrentSpan(
        "access.path",
        background ? "stale_recheck" : "awaited_recheck"
      );
      yield* recheck(key, live, background);
    });
};
