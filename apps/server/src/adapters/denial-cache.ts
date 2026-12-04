import { Clock, Duration, Effect } from "effect";

const CAPACITY = 2000;

interface Denial<E> {
  readonly error: E;
  readonly until: number;
}

export const makeDenialCache = <E>(
  ttl: Duration.DurationInput,
  isDenial: (error: E) => boolean,
  capacity = CAPACITY
) =>
  Effect.sync(() => {
    const ttlMs = Duration.toMillis(ttl);
    const denied = new Map<string, Denial<E>>();
    const remember = (key: string, error: E, now: number) => {
      denied.delete(key);
      if (denied.size >= capacity) {
        for (const [seen, denial] of denied) {
          if (denial.until <= now) {
            denied.delete(seen);
          }
        }
      }
      if (denied.size >= capacity) {
        const oldest = denied.keys().next();
        if (!oldest.done) {
          denied.delete(oldest.value);
        }
      }
      denied.set(key, { error, until: now + ttlMs });
    };
    return <A, R>(key: string, check: Effect.Effect<A, E, R>) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) => {
        const cached = denied.get(key);
        if (cached !== undefined && cached.until > now) {
          return Effect.annotateCurrentSpan(
            "access.path",
            "cached_denial"
          ).pipe(Effect.zipRight(Effect.fail(cached.error)));
        }
        return check.pipe(
          Effect.tapBoth({
            onFailure: (error) =>
              Effect.sync(() =>
                isDenial(error) ? remember(key, error, now) : denied.delete(key)
              ),
            onSuccess: () => Effect.sync(() => denied.delete(key)),
          })
        );
      });
  });
