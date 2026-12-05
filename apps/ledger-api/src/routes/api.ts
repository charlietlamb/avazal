import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import { LedgerHandlersLive } from "@avazal/ledger/api/ledger-handlers";
import {
  HttpApiBuilder,
  HttpServer,
  HttpServerResponse,
  OpenApi,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { LedgerAuthenticationLive } from "../auth/ledger-authentication-live";

const ApiLive = Layer.mergeAll(
  HttpServer.layerContext,
  HttpApiBuilder.Router.Live,
  HttpApiBuilder.Middleware.layer
).pipe(
  Layer.provideMerge(
    HttpApiBuilder.api(LedgerApi).pipe(
      Layer.provide(LedgerHandlersLive),
      Layer.provide(LedgerAuthenticationLive)
    )
  )
);

export const makeApi = Effect.gen(function* () {
  const context = yield* Layer.build(ApiLive);
  const app = yield* Effect.provide(HttpApiBuilder.httpApp, context);
  return Effect.provide(app, context);
});

export const openApiDocument = HttpServerResponse.json(
  OpenApi.fromApi(LedgerApi)
).pipe(Effect.orDie);
