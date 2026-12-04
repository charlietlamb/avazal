import { HttpServer } from "@effect/platform";
import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { LedgerApiConfig } from "./config";
import { LedgerApiLive } from "./ledger-api-live";
import { makeRouter } from "./router";

const ServerLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const router = yield* makeRouter;
    const { port } = yield* LedgerApiConfig;
    return HttpServer.serve(router).pipe(
      Layer.provide(BunHttpServer.layer({ port }))
    );
  })
).pipe(Layer.provide(LedgerApiLive));

BunRuntime.runMain(Layer.launch(ServerLive), { disablePrettyLogger: true });
