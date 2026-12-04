import type { EventStore, Viewer } from "@avazal/ledger/store";
import { HttpApiBuilder, HttpServer } from "@effect/platform";
import { Effect, Layer } from "effect";
import { LedgerHttpLive } from "./ledger-handlers";
import { LOCAL_HOST } from "./local-config";
import { makeMcpHandler } from "./mcp-handler";
import { makeScenarioWebhook, scenarioWebhookPath } from "./scenario-webhook";
import type { ScenarioWebhookSources } from "./scenario-webhook-config";

export const makeLocalApp = <E>(
  port: number,
  services: Layer.Layer<EventStore | Viewer, E>,
  scenarioSources?: ScenarioWebhookSources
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
    const webhook = scenarioSources?.size
      ? makeScenarioWebhook(scenarioSources, context)
      : undefined;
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
      if (webhook && url.pathname.startsWith(scenarioWebhookPath)) {
        return webhook(request, url.pathname.slice(scenarioWebhookPath.length));
      }
      return url.pathname === "/mcp" ? mcp(request) : rest.handler(request);
    };
  });
