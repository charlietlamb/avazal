import { type Duration, Effect, Option, Queue } from "effect";

export interface Wake {
  readonly nudge: Effect.Effect<void>;
  readonly sleep: (
    until: Option.Option<Duration.DurationInput>
  ) => Effect.Effect<void>;
}

export const makeWake: Effect.Effect<Wake> = Effect.map(
  Queue.sliding<void>(1),
  (nudges) => ({
    nudge: Effect.asVoid(Queue.offer(nudges, undefined)),
    sleep: Option.match({
      onNone: () => Queue.take(nudges),
      onSome: (after) =>
        Effect.asVoid(Effect.timeoutOption(Queue.take(nudges), after)),
    }),
  })
);

export const runWhenDue = <E, R>(
  wake: Wake,
  pass: Effect.Effect<Option.Option<Duration.DurationInput>, E, R>
): Effect.Effect<never, E, R> =>
  Effect.forever(Effect.flatMap(pass, wake.sleep));
