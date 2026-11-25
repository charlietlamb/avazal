import { Clock, Effect, FiberRef, Option, Ref } from "effect";

export interface SlackTally {
  readonly calls: number;
  readonly ms: number;
}

const current = FiberRef.unsafeMake(Option.none<Ref.Ref<SlackTally>>());

export const withSlackTally = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<readonly [A, SlackTally], E, R> =>
  Effect.gen(function* () {
    const tally = yield* Ref.make<SlackTally>({ calls: 0, ms: 0 });
    const result = yield* Effect.locally(effect, current, Option.some(tally));
    return [result, yield* Ref.get(tally)] as const;
  });

export const tallied = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(FiberRef.get(current), (tally) =>
    Option.match(tally, {
      onNone: () => effect,
      onSome: (ref) =>
        Effect.flatMap(Clock.currentTimeMillis, (start) =>
          Effect.ensuring(
            effect,
            Effect.flatMap(Clock.currentTimeMillis, (end) =>
              Ref.update(ref, ({ calls, ms }) => ({
                calls: calls + 1,
                ms: ms + end - start,
              }))
            )
          )
        ),
    })
  );
