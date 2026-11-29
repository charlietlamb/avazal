import { Effect, type Predicate } from "effect";

export const retryOnce = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  retryable: Predicate.Predicate<E> = () => true
) => Effect.retry(effect, { times: 1, while: retryable });
