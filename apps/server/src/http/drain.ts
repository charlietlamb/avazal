import {
  Context,
  Deferred,
  type Duration,
  Effect,
  Option,
  Schedule,
} from "effect";
import { type Fetch, isAlwaysServed, serverBusy } from "./server-busy";

const DRAIN_DEADLINE = "20 seconds";
const DRAIN_POLL = "50 millis";

export class Shutdown extends Context.Tag("@avazal/server/Shutdown")<
  Shutdown,
  Deferred.Deferred<void>
>() {}

export const makeDrain = (deadline: Duration.DurationInput = DRAIN_DEADLINE) =>
  Effect.map(Deferred.make<void>(), (shutdown) => {
    let inFlight = 0;
    let draining = false;

    const track =
      (fetch: Fetch): Fetch =>
      async (request) => {
        if (draining && isAlwaysServed(request)) {
          return serverBusy();
        }
        inFlight += 1;
        try {
          return await fetch(request);
        } finally {
          inFlight -= 1;
        }
      };

    const drain = (server: Pick<Bun.Server<unknown>, "stop">) =>
      Effect.gen(function* () {
        draining = true;
        server.stop(false);
        yield* Deferred.succeed(shutdown, undefined);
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

    return { track, drain, shutdown };
  });
