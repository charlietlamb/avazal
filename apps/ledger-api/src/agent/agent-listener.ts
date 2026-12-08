import { AGENT_PORT } from "@avazal/ledger/agent/agent-host";
import { MCP_PATH } from "@avazal/ledger/api/endpoints";
import { Effect, Option } from "effect";
import { Eve } from "./eve";

type Handler = (request: Request) => Promise<Response>;

export const serveAgent = (ledger: Handler) =>
  Effect.gen(function* () {
    const eve = yield* Eve;
    if (Option.isNone(eve)) {
      return;
    }
    const { fetch } = eve.value;
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port: AGENT_PORT,
          fetch: (request) =>
            new URL(request.url).pathname === MCP_PATH
              ? ledger(request)
              : fetch(request),
        })
      ),
      (server) => Effect.promise(() => server.stop())
    );
    yield* Effect.logInfo("ledger agent listening on loopback").pipe(
      Effect.annotateLogs({ port: AGENT_PORT })
    );
  });
