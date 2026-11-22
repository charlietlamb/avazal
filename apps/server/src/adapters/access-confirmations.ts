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
   behind one burst of rechecks; only a definite refusal forgets one. */
export const accessConfirmations = <K, E>(
  store: ConfirmationStore<K>,
  busy: (error: E) => boolean,
  fresh: Duration.Duration
) => {
  const within = (key: K, age: Duration.Duration) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const at = yield* store.confirmedAt(key);
      return Option.exists(
        at,
        (time) => now - time.getTime() < Duration.toMillis(age)
      );
    });
  const confirm = (key: K) =>
    Clock.currentTimeMillis.pipe(
      Effect.flatMap((now) => store.confirm(key, new Date(now)))
    );
  return <R>(key: K, check: Effect.Effect<void, E, R>) =>
    Effect.gen(function* () {
      if (yield* within(key, fresh)) {
        return;
      }
      yield* check.pipe(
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
    });
};
