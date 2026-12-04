import { DeviceExpiryLive } from "@avazal/agents/services/device-runs";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { Auth } from "@avazal/auth";
import { AuthConfig } from "@avazal/auth/config";
import { publicOrigins } from "@avazal/auth/oauth/resource-config";
import { probeKeyProvider } from "@avazal/crypto/keys/key-probe";
import { RedactedLoggerLive } from "@avazal/crypto/log-redaction";
import { Context, Effect, Layer, Record, Runtime } from "effect";
import { GrantFollowUpsLive } from "./adapters/grant-follow-ups";
import { AssistantCallsLive } from "./assistant/run-assistant-call";
import { ServerConfig } from "./config";
import { DevSandbox } from "./dev/dev-sandbox";
import { Admission, AdmissionLive } from "./http/admission";
import { compress } from "./http/compression";
import { makeDrain, Shutdown } from "./http/drain";
import { unhandledResponse } from "./http/error-envelope";
import { revalidate } from "./http/etag";
import { MemoryGate, MemoryGateLive } from "./http/memory-gate";
import { makePublicOrigin } from "./http/public-origin";
import { withRetryAfter } from "./http/retry-after";
import { AppLive } from "./layers/app";
import { ObservabilityLive } from "./observability/observability";
import { RouteTally, RouteTallyLive } from "./observability/route-tally";
import { RuntimeStatsLive } from "./observability/runtime-stats";
import { type DevRoutes, route } from "./routes";
import { makeApiHandler } from "./routes/api";
import { makeConsentErrorUrlOf } from "./routes/auth/consent-error-url";
import { onlyFromLoopback } from "./routes/dev/loopback-guard";
import { makeDeepHealth } from "./routes/health/deep";
import { DocumentWorkerLive } from "./worker/document-worker";
import { WorkerLive } from "./worker/worker-live";

export class HttpServer extends Context.Tag("@avazal/server/HttpServer")<
  HttpServer,
  Bun.Server<unknown>
>() {}

const IDLE_TIMEOUT_SECONDS = 120;

const loadDevRoutes = Effect.gen(function* () {
  const [{ DEV_SIGN_IN_PATH, makeDevSignIn }, { makeDemoRoutes }] =
    yield* Effect.promise(() =>
      Promise.all([import("./routes/dev/sign-in"), import("./routes/dev/demo")])
    );
  const routes: DevRoutes = {
    [`POST ${DEV_SIGN_IN_PATH}`]: yield* makeDevSignIn,
    ...(yield* makeDemoRoutes),
  };
  return Record.map(routes, onlyFromLoopback);
});

const makeDevRoutes = Effect.flatMap(DevSandbox, ({ enabled }) =>
  enabled ? loadDevRoutes : Effect.succeed<DevRoutes>({})
);

export const makeFetch = Effect.gen(function* () {
  const auth = yield* Auth;
  const { url } = yield* AuthConfig;
  const origins = yield* publicOrigins;
  const publicOrigin = makePublicOrigin(origins, url);
  const api = yield* makeApiHandler(publicOrigin);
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
          consentErrorUrlOf,
          origins,
          publicOrigin
        )
      )
    );
});

export const makeServedFetch = Effect.gen(function* () {
  const { guard } = yield* MemoryGate;
  const { admit } = yield* Admission;
  const { track, drain, shutdown } = yield* makeDrain();
  const fetch = track(
    withRetryAfter(
      guard(admit(yield* Effect.provideService(makeFetch, Shutdown, shutdown)))
    )
  );
  return { fetch, drain };
});

const HttpServerLive = Layer.scoped(
  HttpServer,
  Effect.gen(function* () {
    const config = yield* ServerConfig;
    const tally = yield* RouteTally;
    const { fetch, drain } = yield* makeServedFetch;
    const runtime = yield* Effect.runtime<never>();
    const onError = (error: unknown) =>
      Runtime.runSync(runtime)(unhandledResponse(error));
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          fetch: tally.measure(fetch, onError),
          error: onError,
          hostname: config.host,
          port: config.port,
          idleTimeout: IDLE_TIMEOUT_SECONDS,
        })
      ),
      drain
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
  ).pipe(
    Layer.provide(Layer.mergeAll(RouteTallyLive, MemoryGateLive, AdmissionLive))
  )
).pipe(
  Effect.provide(AppLive),
  Effect.scoped,
  Effect.provide(ObservabilityLive.pipe(Layer.provideMerge(RedactedLoggerLive)))
);
