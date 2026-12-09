import { AGENT_HOST_ROUTE, AGENT_PORT } from "@avazal/ledger/agent/agent-host";
import { Effect, Option } from "effect";
import { Eve } from "./eve";

export const serveAgent = Effect.gen(function* () {
  const eve = yield* Eve;
  if (Option.isNone(eve)) {
    return;
  }
  const { fetch, host } = eve.value;
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: AGENT_PORT,
        fetch: (request) =>
          new URL(request.url).pathname.startsWith(`${AGENT_HOST_ROUTE}/`)
            ? host(request)
            : fetch(request),
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );
  yield* Effect.logInfo("ledger agent listening on loopback").pipe(
    Effect.annotateLogs({ port: AGENT_PORT })
  );
});
