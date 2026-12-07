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
import { Effect, Either, Layer } from "effect";
import { LedgerAuthenticationLive } from "../auth/ledger-authentication-live";
import { LedgerApiConfig } from "../config";
import { SourceConnectorsLive } from "../sources/source-connectors-live";
import { compactDecodeError } from "./decode-error";
import { checkBody } from "./request-body";

const ApiLive = Layer.mergeAll(
  HttpServer.layerContext,
  HttpApiBuilder.Router.Live,
  HttpApiBuilder.Middleware.layer
).pipe(
  Layer.provideMerge(
    HttpApiBuilder.api(LedgerApi).pipe(
      Layer.provide(
        LedgerHandlersLive.pipe(Layer.provide(SourceConnectorsLive))
      ),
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
  const answer = Effect.flatMap(app, compactDecodeError);
  return Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => {
    if (!catalogPaths.has(request.url.split("?")[0] ?? "")) {
      return Effect.succeed(HttpServerResponse.empty({ status: 404 }));
    }
    return request.method === "POST"
      ? Effect.flatMap(checkBody, (body) =>
          Either.match(body, {
            onLeft: Effect.succeed,
            onRight: (checked) =>
              Effect.provideService(
                answer,
                HttpServerRequest.HttpServerRequest,
                checked
              ),
          })
        )
      : answer;
  });
});

export const makeOpenApiDocument = Effect.map(LedgerApiConfig, ({ apiUrl }) =>
  HttpServerResponse.json({
    ...OpenApi.fromApi(LedgerApi),
    servers: [{ url: apiUrl }],
  }).pipe(Effect.orDie)
);
