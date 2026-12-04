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
  Effect.gen(function* () {
    const context = yield* Layer.build(services);
    const rest = yield* Effect.acquireRelease(
      Effect.sync(() =>
        HttpApiBuilder.toWebHandler(
          Layer.mergeAll(
            LedgerHttpLive.pipe(Layer.provide(Layer.succeedContext(context))),
            HttpServer.layerContext
          )
        )
      ),
      ({ dispose }) => Effect.promise(dispose)
    );

    const mcp = makeMcpHandler(rest.handler);
    const authorities = new Set(
      [LOCAL_HOST, "localhost"].flatMap((host) =>
        port === 80 ? [host, `${host}:80`] : [`${host}:${port}`]
      )
    );

    return (request: Request) => {
      const url = new URL(request.url);
      const host = request.headers.get("host");
      const origin = request.headers.get("origin");
      if (
        url.protocol !== "http:" ||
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
  });
