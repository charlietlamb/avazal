import { LocalPostgresLive } from "@avazal/ledger/postgres/local";
import { EventStoreLive } from "@avazal/ledger/postgres/store";
import { BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { makeLocalApp } from "./local-app";
import { LOCAL_HOST, LocalViewerLive, localPort } from "./local-config";
import { scenarioWebhookSources } from "./scenario-webhook-config";

const services = Layer.mergeAll(
  EventStoreLive.pipe(Layer.provide(LocalPostgresLive)),
  LocalViewerLive
);

const main = Effect.gen(function* () {
  const port = yield* localPort;
  const scenarioSources = yield* scenarioWebhookSources;
  const fetch = yield* makeLocalApp(port, services, scenarioSources);
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        fetch,
        hostname: LOCAL_HOST,
        port,
        maxRequestBodySize: 16 * 1024 * 1024,
      })
    ),
    (server) => Effect.promise(() => server.stop())
  );
  yield* Effect.logInfo(`Ledger spike at http://${LOCAL_HOST}:${port}`);
  return yield* Effect.never;
});

BunRuntime.runMain(Effect.scoped(main));
