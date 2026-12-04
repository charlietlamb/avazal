import { Effect, Schedule } from "effect";
import { queryAfter } from "./database-activity";

const connectBackoff = Schedule.exponential("500 millis").pipe(
  Schedule.union(Schedule.spaced("30 seconds"))
);

export const reconnectOnActivity = <E, R>(
  session: Effect.Effect<number, E, R>
) =>
  session.pipe(
    Effect.retry(connectBackoff),
    Effect.flatMap(queryAfter),
    Effect.forever
  );
