import { Duration, Effect, Schedule } from "effect";

const POLL_EVERY = Duration.millis(100);

const shown = (value: unknown) =>
  JSON.stringify(value, (_, v) => (typeof v === "bigint" ? v.toString() : v));

export const eventually = <A, E, R>(
  probe: Effect.Effect<A, E, R>,
  done: (value: A) => boolean,
  timeoutMillis = 15_000
) =>
  Effect.repeat(
    probe,
    Schedule.spaced(POLL_EVERY).pipe(
      Schedule.upTo(Duration.millis(timeoutMillis)),
      Schedule.whileInput((value: A) => !done(value)),
      Schedule.passthrough
    )
  ).pipe(
    Effect.flatMap((value) =>
      done(value)
        ? Effect.succeed(value)
        : Effect.die(`condition not met: ${shown(value)}`)
    )
  );
