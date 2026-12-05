import { publicOperations } from "@avazal/ledger/api/catalog";
import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import { LedgerHandlersLive } from "@avazal/ledger/api/ledger-handlers";
import {
  HttpApiBuilder,
  HttpServer,
  HttpServerRequest,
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

const catalogPaths = new Set(
  publicOperations().map((operation) => operation.path)
);

export const makeApi = Effect.gen(function* () {
  const context = yield* Layer.build(ApiLive);
  const app = Effect.provide(
    yield* Effect.provide(HttpApiBuilder.httpApp, context),
    context
  );
  return Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
    catalogPaths.has(request.url.split("?")[0] ?? "")
      ? app
      : Effect.succeed(HttpServerResponse.empty({ status: 404 }))
  );
});

export const openApiDocument = HttpServerResponse.json(
  OpenApi.fromApi(LedgerApi)
).pipe(Effect.orDie);
