import { Clock, Duration, Effect, HashMap, Option, Ref } from "effect";

const FRESH = Duration.minutes(5);
const STALE = Duration.hours(1);

/* Slack rate-limits files.info per workspace, and every open canvas tab,
   title and background refresh checks access. A confirmed check is reused
   while fresh and stands in for a busy Slack until it goes stale. */
export const accessConfirmations = <E>(busy: (error: E) => boolean) =>
  Effect.gen(function* () {
    const confirmed = yield* Ref.make(HashMap.empty<string, number>());
    const within = (key: string, age: Duration.Duration) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const at = HashMap.get(yield* Ref.get(confirmed), key);
        return Option.exists(at, (time) => now - time < Duration.toMillis(age));
      });
    const confirm = (key: string) =>
      Clock.currentTimeMillis.pipe(
        Effect.flatMap((now) =>
          Ref.update(confirmed, (entries) =>
            HashMap.set(
              HashMap.filter(
                entries,
                (at) => now - at < Duration.toMillis(STALE)
              ),
              key,
              now
            )
          )
        )
      );
    const forget = (key: string) => Ref.update(confirmed, HashMap.remove(key));
    return <R>(key: string, check: Effect.Effect<void, E, R>) =>
      Effect.gen(function* () {
        if (yield* within(key, FRESH)) {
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
          Effect.tapError((error) => (busy(error) ? Effect.void : forget(key)))
        );
      });
  });
