import { type Duration, Effect, Option } from "effect";

export interface BulkheadOptions {
  readonly queued: number;
  readonly running: number;
  readonly wait: Duration.DurationInput;
}

export const makeBulkhead = ({ queued, running, wait }: BulkheadOptions) =>
  Effect.gen(function* () {
    const slots = yield* Effect.makeSemaphore(running);
    const admissions = yield* Effect.makeSemaphore(running + queued);
    return <A, E, R>(
      effect: Effect.Effect<A, E, R>
    ): Effect.Effect<Option.Option<A>, E, R> =>
      Effect.uninterruptibleMask((restore) =>
        Effect.flatMap(
          Effect.timeoutOption(Effect.interruptible(slots.take(1)), wait),
          Option.match({
            onNone: () => Effect.succeedNone,
            onSome: () =>
              Effect.asSome(Effect.ensuring(restore(effect), slots.release(1))),
          })
        )
      ).pipe(admissions.withPermitsIfAvailable(1), Effect.map(Option.flatten));
  });
