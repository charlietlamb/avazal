import { HttpServer } from "@effect/platform";
import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { LedgerApiConfig } from "./config";
import { LedgerApiLive } from "./ledger-api-live";
import { makeRouter } from "./router";

const IDLE_TIMEOUT_SECONDS = 120;

const ServerLive = Layer.unwrapScoped(
  Effect.gen(function* () {
    const router = yield* makeRouter;
    const { host, port } = yield* LedgerApiConfig;
    return HttpServer.serve(router).pipe(
      Layer.provide(
        BunHttpServer.layer({
          hostname: host,
          port,
          idleTimeout: IDLE_TIMEOUT_SECONDS,
        })
      )
    );
  })
).pipe(Layer.provide(LedgerApiLive));

BunRuntime.runMain(Layer.launch(ServerLive), { disablePrettyLogger: true });
