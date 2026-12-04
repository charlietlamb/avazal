import type { EventStore, Viewer } from "@avazal/ledger/store";
import { HttpApiBuilder, HttpServer } from "@effect/platform";
import { Effect, Layer } from "effect";
import { LedgerHttpLive } from "./ledger-handlers";
import { LOCAL_HOST } from "./local-config";
import { makeMcpHandler } from "./mcp-handler";

export const makeLocalApp = <E>(
  port: number,
  services: Layer.Layer<EventStore | Viewer, E>
) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const rest = HttpApiBuilder.toWebHandler(
        Layer.mergeAll(
          LedgerHttpLive.pipe(Layer.provide(services)),
          HttpServer.layerContext
        )
      );
      const mcp = makeMcpHandler(rest.handler);
      const authorities = new Set([
        `${LOCAL_HOST}:${port}`,
        `localhost:${port}`,
      ]);

      const fetch = (request: Request) => {
        const url = new URL(request.url);
        const host = request.headers.get("host");
        const origin = request.headers.get("origin");
        if (
          !authorities.has(url.host) ||
          (host !== null && !authorities.has(host)) ||
          (origin !== null && origin !== url.origin)
        ) {
          return Promise.resolve(
            new Response("Loopback requests only", { status: 403 })
          );
        }
        return url.pathname === "/mcp" ? mcp(request) : rest.handler(request);
      };

      return { fetch, dispose: rest.dispose };
    }),
    ({ dispose }) => Effect.promise(dispose)
  ).pipe(Effect.map(({ fetch }) => fetch));
