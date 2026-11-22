import { Clock, Duration, Effect, Option } from "effect";

const STALE = Duration.days(7);

export interface ConfirmationStore<K> {
  readonly confirm: (key: K, at: Date) => Effect.Effect<void>;
  readonly confirmedAt: (key: K) => Effect.Effect<Option.Option<Date>>;
  readonly forget: (key: K) => Effect.Effect<void>;
}

/* Slack rate-limits files.info per workspace, and every open canvas tab,
   title, Files listing and background refresh checks access. A confirmed
   check is reused while fresh and stands in for a busy Slack until it goes
   stale. Confirmations are durable so a restart cannot hide every canvas
   behind one burst of rechecks; only a definite refusal forgets one.
   Listings revalidate: a confirmation short of stale shows at once while
   Slack is asked again in the background, so a refusal hides it next time. */
export const accessConfirmations = <K, E>(
  store: ConfirmationStore<K>,
  busy: (error: E) => boolean,
  fresh: Duration.Duration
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
  const rechecking = new Set<string>();
  const recheck = <R>(key: K, live: Effect.Effect<void, E, R>) => {
    const id = JSON.stringify(key);
    if (rechecking.has(id)) {
      return Effect.void;
    }
    rechecking.add(id);
    return live.pipe(
      Effect.ignore,
      Effect.ensuring(Effect.sync(() => rechecking.delete(id))),
      Effect.forkDaemon,
      Effect.asVoid
    );
  };
  return <R>(key: K, check: Effect.Effect<void, E, R>, revalidate = false) =>
    Effect.gen(function* () {
      const confirmed = yield* age(key);
      if (Option.exists(confirmed, (ms) => ms < Duration.toMillis(fresh))) {
        return;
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
      if (
        revalidate &&
        Option.exists(confirmed, (ms) => ms < Duration.toMillis(STALE))
      ) {
        return yield* recheck(key, live);
      }
      yield* live;
    });
};
