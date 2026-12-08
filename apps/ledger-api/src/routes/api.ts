import { summarizeCause } from "@avazal/crypto/log-redaction";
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
import { Cause, Effect, Either, Layer } from "effect";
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

const privateApprovalPaths = new Set([
  "/v1/entities.get",
  "/v1/inbox.counts",
  "/v1/inbox.get",
  "/v1/inbox.list",
]);

const pathOf = (url: string) => url.split("?")[0] ?? "";

const logFailure = (cause: Cause.Cause<unknown>) =>
  Cause.isInterruptedOnly(cause)
    ? Effect.void
    : Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
        Effect.logError("ledger request failed").pipe(
          Effect.annotateLogs({
            operation: pathOf(request.url),
            error: summarizeCause(cause),
          })
        )
      );

export const makeApi = Effect.gen(function* () {
  const context = yield* Layer.build(ApiLive);
  const app = Effect.provide(
    yield* Effect.provide(HttpApiBuilder.httpApp, context),
    context
  );
  const answer = app.pipe(
    Effect.tapErrorCause(logFailure),
    Effect.flatMap(compactDecodeError)
  );
  return Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => {
    const path = pathOf(request.url);
    if (!catalogPaths.has(path)) {
      return Effect.succeed(HttpServerResponse.empty({ status: 404 }));
    }
    const respond = privateApprovalPaths.has(path)
      ? Effect.map(answer, (response) =>
          HttpServerResponse.setHeader(
            response,
            "cache-control",
            "private, no-store"
          )
        )
      : answer;
    return request.method === "POST"
      ? Effect.flatMap(checkBody, (body) =>
          Either.match(body, {
            onLeft: Effect.succeed,
            onRight: (checked) =>
              Effect.provideService(
                respond,
                HttpServerRequest.HttpServerRequest,
                checked
              ),
          })
        )
      : respond;
  });
});

export const makeOpenApiDocument = Effect.map(LedgerApiConfig, ({ apiUrl }) =>
  HttpServerResponse.json({
    ...OpenApi.fromApi(LedgerApi),
    servers: [{ url: apiUrl }],
  }).pipe(Effect.orDie)
);
