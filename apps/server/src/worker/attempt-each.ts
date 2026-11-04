import { Effect } from "effect";

export const attemptEach = <A, E, R>(
  effects: Iterable<Effect.Effect<A, E, R>>
): Effect.Effect<void, E, R> =>
  Effect.all(effects, { mode: "either" }).pipe(
    Effect.flatMap((results) => Effect.all(results, { discard: true }))
  );
