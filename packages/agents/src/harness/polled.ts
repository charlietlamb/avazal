import { Chunk, Duration, Effect, Option, Schedule, Stream } from "effect";
import type { Framed } from "./harness";
import { type HarnessError, isRetryable, vendorWait } from "./harness-error";

export interface Page<S> {
  readonly final: boolean;
  readonly items: readonly Framed[];
  readonly next: S;
}

export interface PollOptions {
  readonly every: Duration.DurationInput;
  readonly max: Duration.DurationInput;
}

const RETRY = Schedule.exponential("2 seconds").pipe(
  Schedule.intersect(vendorWait),
  Schedule.whileInput(isRetryable),
  Schedule.intersect(Schedule.recurs(5))
);

interface Cycle<S> {
  readonly done: boolean;
  readonly first: boolean;
  readonly idle: number;
  readonly state: S;
}

const backoff = (options: PollOptions, idle: number) =>
  Duration.min(
    Duration.times(Duration.decode(options.every), 2 ** Math.min(idle, 8)),
    Duration.decode(options.max)
  );

export const polled = <S>(
  initial: S,
  poll: (state: S) => Effect.Effect<Page<S>, HarnessError>,
  options: PollOptions
): Stream.Stream<Framed, HarnessError> =>
  Stream.unfoldChunkEffect(
    { state: initial, idle: 0, first: true, done: false } as Cycle<S>,
    (cycle) =>
      cycle.done
        ? Effect.succeed(Option.none())
        : Effect.gen(function* () {
            if (!cycle.first) {
              yield* Effect.sleep(backoff(options, cycle.idle));
            }
            const page = yield* poll(cycle.state).pipe(Effect.retry(RETRY));
            return Option.some([
              Chunk.fromIterable(page.items),
              {
                state: page.next,
                idle: page.items.length === 0 ? cycle.idle + 1 : 0,
                first: false,
                done: page.final,
              },
            ] as const);
          })
  );
