import { DeviceExpiryLive } from "@avazal/agents/services/device-runs";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { Auth } from "@avazal/auth";
import { optionalRedacted, optionalString } from "@avazal/config";
import {
  githubAppConfig,
  githubWebhookSecret,
} from "@avazal/config/github-app";
import { ledgerGithubOAuthConfig } from "@avazal/config/github-ledger-oauth";
import { probeKeyProvider } from "@avazal/crypto/keys/key-probe";
import { RedactedLoggerLive } from "@avazal/crypto/log-redaction";
import { LedgerHttp, LedgerHttpLive } from "@avazal/ledger-api/ledger-http";
import { Context, Effect, Layer, Option, Record, Runtime } from "effect";
import { GrantFollowUpsLive } from "./adapters/grant-follow-ups";
import { LedgerGmailFeedLive } from "./adapters/ledger-gmail-feed";
import { ProductActivityLive } from "./analytics/product-activity";
import { AssistantCallsLive } from "./assistant/run-assistant-call";
import { ServerConfig } from "./config";
import { DevSandbox } from "./dev/dev-sandbox";
import { Admission, AdmissionLive } from "./http/admission";
import { compress } from "./http/compression";
import { makeDrain, Shutdown } from "./http/drain";
import { unhandledResponse } from "./http/error-envelope";
import { revalidate } from "./http/etag";
import { MemoryGate, MemoryGateLive } from "./http/memory-gate";
import { withRetryAfter } from "./http/retry-after";
import { withSecurityHeaders } from "./http/security-headers";
import type { Fetch } from "./http/server-busy";
import { AppLive } from "./layers/app";
import { ObservabilityLive } from "./observability/observability";
import { RouteTally, RouteTallyLive } from "./observability/route-tally";
import { RuntimeStatsLive } from "./observability/runtime-stats";
import { type DevRoutes, route } from "./routes";
import { makeApiHandler } from "./routes/api";
import { makeConsentErrorUrlOf } from "./routes/auth/consent-error-url";
import { makeDiscovery } from "./routes/auth/discovery";
import { onlyFromLoopback } from "./routes/dev/loopback-guard";
import { withGithubLedger } from "./routes/github-ledger";
import { makeDeepHealth } from "./routes/health/deep";
import { withLedgerHealth } from "./routes/ledger-health";
import { withSlackLedger } from "./routes/slack-ledger";
import { makeStaff } from "./staff/live";
import { withStaff } from "./staff/route";
import { DocumentWorkerLive } from "./worker/document-worker";
import { WorkerLive } from "./worker/worker-live";

class HttpServer extends Context.Tag("@avazal/server/HttpServer")<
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
  const discovery = yield* makeDiscovery;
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
          discovery,
          api,
          devRoutes,
          deepHealth,
          consentErrorUrlOf
        )
      )
    );
});

const makeHostedFetch = Effect.gen(function* () {
  const workspace = yield* makeFetch;
  const ledger = yield* LedgerHttp;
  const github = yield* ledgerGithubOAuthConfig;
  const ledgerStored = Option.isSome(
    yield* optionalRedacted("LEDGER_DATABASE_URL")
  );
  const githubEnabled =
    Option.isSome(github) &&
    ledgerStored &&
    Option.isSome(yield* githubAppConfig) &&
    Option.isSome(yield* githubWebhookSecret);
  const slackEnabled =
    ledgerStored &&
    Option.isSome(yield* optionalString("LEDGER_SLACK_CLIENT_ID"));
  const withGithub = githubEnabled
    ? withGithubLedger(workspace, ledger.handle, github.value.siteOrigin)
    : workspace;
  const handleWorkspace = slackEnabled
    ? withSlackLedger(withGithub, ledger.handle)
    : withGithub;
  return withStaff(
    yield* makeStaff,
    withLedgerHealth(
      (request) => ledger.route(request) ?? handleWorkspace(request),
      ledger.handle
    )
  );
});

const servedFetch = <E, R>(makeHandler: Effect.Effect<Fetch, E, R>) =>
  Effect.gen(function* () {
    const { guard } = yield* MemoryGate;
    const { admit } = yield* Admission;
    const { track, drain, shutdown } = yield* makeDrain();
    const fetch = track(
      withSecurityHeaders(
        withRetryAfter(
          guard(
            admit(yield* Effect.provideService(makeHandler, Shutdown, shutdown))
          )
        )
      )
    );
    return { fetch, drain };
  });

export const makeServedFetch = servedFetch(makeFetch);

const HttpServerLive = Layer.scoped(
  HttpServer,
  Effect.gen(function* () {
    const config = yield* ServerConfig;
    const tally = yield* RouteTally;
    const { fetch, drain } = yield* servedFetch(makeHostedFetch);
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
    HttpServerLive.pipe(
      Layer.provide(LedgerHttpLive),
      Layer.provide(LedgerGmailFeedLive),
      Layer.provide(ProductActivityLive)
    ),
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
