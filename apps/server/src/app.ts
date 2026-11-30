import { DeviceExpiryLive } from "@avazal/agents/services/device-runs";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { Auth } from "@avazal/auth";
import { probeKeyProvider } from "@avazal/crypto/keys/key-probe";
import { RedactedLoggerLive } from "@avazal/crypto/log-redaction";
import { Context, Effect, Layer, Record, Runtime } from "effect";
import { GrantFollowUpsLive } from "./adapters/grant-follow-ups";
import { AssistantCallsLive } from "./assistant/run-assistant-call";
import { ServerConfig } from "./config";
import { DevSandbox } from "./dev/dev-sandbox";
import { compress } from "./http/compression";
import { unhandledResponse } from "./http/error-envelope";
import { revalidate } from "./http/etag";
import { MemoryGate, MemoryGateLive } from "./http/memory-gate";
import { withRetryAfter } from "./http/retry-after";
import { AppLive } from "./layers/app";
import { ObservabilityLive } from "./observability/observability";
import { RouteTally, RouteTallyLive } from "./observability/route-tally";
import { RuntimeStatsLive } from "./observability/runtime-stats";
import { type DevRoutes, route } from "./routes";
import { makeApiHandler } from "./routes/api";
import { makeConsentErrorUrlOf } from "./routes/auth/consent-error-url";
import { makeDemoRoutes } from "./routes/dev/demo";
import { onlyFromLoopback } from "./routes/dev/loopback-guard";
import { DEV_SIGN_IN_PATH, makeDevSignIn } from "./routes/dev/sign-in";
import { makeDeepHealth } from "./routes/health/deep";
import { DocumentWorkerLive } from "./worker/document-worker";
import { WorkerLive } from "./worker/worker-live";

export class HttpServer extends Context.Tag("@avazal/server/HttpServer")<
  HttpServer,
  Bun.Server<unknown>
>() {}

const IDLE_TIMEOUT_SECONDS = 120;

const makeDevRoutes = Effect.gen(function* () {
  const routes: DevRoutes = (yield* DevSandbox).enabled
    ? {
        [`POST ${DEV_SIGN_IN_PATH}`]: yield* makeDevSignIn,
        ...(yield* makeDemoRoutes),
      }
    : {};
  return Record.map(routes, onlyFromLoopback);
});

export const makeFetch = Effect.gen(function* () {
  const auth = yield* Auth;
  const api = yield* makeApiHandler;
  const devRoutes = yield* makeDevRoutes;
  const deepHealth = yield* makeDeepHealth(probeKeyProvider);
  const consentErrorUrlOf = yield* makeConsentErrorUrlOf;
  return async (request: Request) =>
    compress(
      request,
      await revalidate(
        request,
        await route(
          request,
          auth,
          api,
          devRoutes,
          deepHealth,
          consentErrorUrlOf
        )
      )
    );
});

const HttpServerLive = Layer.scoped(
  HttpServer,
  Effect.gen(function* () {
    const config = yield* ServerConfig;
    const tally = yield* RouteTally;
    const { guard } = yield* MemoryGate;
    const fetch = withRetryAfter(guard(yield* makeFetch));
    const runtime = yield* Effect.runtime<never>();
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          fetch: (request) => {
            tally.record(request);
            return fetch(request);
          },
          error: (error) => Runtime.runSync(runtime)(unhandledResponse(error)),
          hostname: config.host,
          port: config.port,
          idleTimeout: IDLE_TIMEOUT_SECONDS,
        })
      ),
      (server) =>
        Effect.promise(() => server.stop(true)).pipe(
          Effect.zipRight(Effect.logInfo("server stopped"))
        )
    );

    yield* Effect.logInfo(
      `server listening on http://${config.host}:${server.port}`
    );

    return server;
  })
);

export const main = Layer.launch(
  Layer.mergeAll(
    HttpServerLive,
    WorkerLive.pipe(Layer.provide(AssistantCallsLive)),
    GrantFollowUpsLive,
    DocumentWorkerLive,
    RunWatcherLive,
    DeviceExpiryLive,
    RuntimeStatsLive
  ).pipe(Layer.provide(Layer.merge(RouteTallyLive, MemoryGateLive)))
).pipe(
  Effect.provide(AppLive),
  Effect.scoped,
  Effect.provide(ObservabilityLive.pipe(Layer.provideMerge(RedactedLoggerLive)))
);
