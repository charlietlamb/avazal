import { type Duration, Effect, Option, Schedule } from "effect";
import type { Fetch } from "./server-busy";

const DRAIN_DEADLINE = "20 seconds";
const DRAIN_POLL = "50 millis";

export const makeDrain = (
  deadline: Duration.DurationInput = DRAIN_DEADLINE
) => {
  let inFlight = 0;

  const track =
    (fetch: Fetch): Fetch =>
    async (request) => {
      inFlight += 1;
      try {
        return await fetch(request);
      } finally {
        inFlight -= 1;
      }
    };

  const drain = (server: Pick<Bun.Server<unknown>, "stop">) =>
    Effect.gen(function* () {
      server.stop(false);
      const settled = yield* Effect.sync(() => inFlight).pipe(
        Effect.repeat({
          schedule: Schedule.spaced(DRAIN_POLL),
          until: (count) => count === 0,
        }),
        Effect.timeoutOption(deadline)
      );
      yield* Option.match(settled, {
        onNone: () =>
          Effect.logWarning("drain deadline reached").pipe(
            Effect.annotateLogs({ inFlight })
          ),
        onSome: () => Effect.logInfo("server drained"),
      });
    });

  return { track, drain };
};
