import { Auth } from "@avazal/auth";
import { AuthConfigLive } from "@avazal/auth/config";
import { OrganizationBrandLive } from "@avazal/auth/organization-brand";
import { OrganizationSeeder } from "@avazal/auth/organization-seeder";
import { OrganizationSettingsLive } from "@avazal/auth/organization-settings";
import { AutumnBillingLive } from "@avazal/billing/autumn-billing";
import { AutumnConfigLive } from "@avazal/billing/autumn-config";
import { CalendarConfigLive } from "@avazal/calendar/google-calendar";
import { PeopleConfigLive } from "@avazal/contacts/google-people";
import { probeKeyProvider } from "@avazal/crypto/key-probe";
import { CryptoLive } from "@avazal/crypto/layers";
import { RedactedLoggerLive } from "@avazal/crypto/log-redaction";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { GooglePostmasterLive } from "@avazal/deliverability/google-postmaster";
import { GoogleWebRiskLive } from "@avazal/deliverability/google-web-risk";
import { PostmasterConfigLive } from "@avazal/deliverability/postmaster-config";
import { RampConfigLive } from "@avazal/deliverability/ramp-config";
import { SystemDnsResolverLive } from "@avazal/deliverability/system-dns-resolver";
import { WebRiskConfigLive } from "@avazal/deliverability/web-risk-config";
import { DocumentContentStoreLive } from "@avazal/documents/content-store";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { GmailConfigLive } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/quota";
import { JobQueueConfigLive, JobQueueSqs, SqsClientLive } from "@avazal/jobs";
import { KeyLifecycleLive } from "@avazal/keys/key-lifecycle-live";
import { OrganizationDeletionLive } from "@avazal/keys/organization-keys";
import { SlackConfigLive } from "@avazal/slack/config";
import { FetchHttpClient } from "@effect/platform";
import { Context, Effect, Layer, Record, Runtime } from "effect";
import { AiLive } from "./ai-live";
import { ChatLive } from "./chat-live";
import { ServerConfig, ServerConfigLive } from "./config";
import { DevSandbox, DevSandboxLive } from "./dev/dev-sandbox";
import { DocumentsFeatureLive } from "./documents-live";
import { GrantFollowUpsLive } from "./grant-follow-ups";
import { unhandledResponse } from "./http/error-envelope";
import { MailLive, MailProviderLive, SendChecksLive } from "./mail-live";
import { RefsLive } from "./refs-live";
import { type DevRoutes, route } from "./routes";
import { makeApiHandler } from "./routes/api";
import { onlyFromLoopback } from "./routes/dev/loopback-guard";
import { DEV_SIGN_IN_PATH, makeDevSignIn } from "./routes/dev/sign-in";
import { makeDeepHealth } from "./routes/health/deep";
import { PushVerifierLive } from "./routes/webhooks/push-verifier";
import { DocumentWorkerLive } from "./worker/document-worker";
import { WorkerLive } from "./worker/worker-live";

export class HttpServer extends Context.Tag("@avazal/server/HttpServer")<
  HttpServer,
  Bun.Server<unknown>
>() {}

const IDLE_TIMEOUT_SECONDS = 120;

const makeDevRoutes = Effect.gen(function* () {
  const routes: DevRoutes = (yield* DevSandbox).enabled
    ? { [DEV_SIGN_IN_PATH]: yield* makeDevSignIn }
    : {};
  return Record.map(routes, onlyFromLoopback);
});

export const makeFetch = Effect.gen(function* () {
  const auth = yield* Auth;
  const api = yield* makeApiHandler;
  const devRoutes = yield* makeDevRoutes;
  const deepHealth = yield* makeDeepHealth(probeKeyProvider);
  return (request: Request) => route(request, auth, api, devRoutes, deepHealth);
});

const HttpServerLive = Layer.scoped(
  HttpServer,
  Effect.gen(function* () {
    const config = yield* ServerConfig;
    const fetch = yield* makeFetch;
    const runtime = yield* Effect.runtime<never>();
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          fetch,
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

const DataLive = CryptoLive.pipe(
  Layer.provideMerge(DatabaseLive.pipe(Layer.provideMerge(DatabaseConfigLive)))
);

const InfrastructureLive = Layer.mergeAll(
  SystemDnsResolverLive,
  DataLive,
  OrganizationDeletionLive.pipe(Layer.provide(DataLive)),
  EmailLive.pipe(Layer.provide(EmailConfigLive)),
  AuthConfigLive,
  GmailConfigLive,
  CalendarConfigLive,
  PeopleConfigLive,
  GmailQuotaLive,
  FetchHttpClient.layer,
  JobQueueSqs.pipe(Layer.provide(JobQueueConfigLive)),
  Layer.succeed(OrganizationSeeder, { seed: async () => undefined }),
  PushVerifierLive,
  DevSandboxLive,
  SlackConfigLive
).pipe(Layer.provideMerge(SqsClientLive));

const BrandedInfrastructureLive = OrganizationBrandLive.pipe(
  Layer.provideMerge(InfrastructureLive)
);

const AppLive = Layer.mergeAll(
  ServerConfigLive,
  OrganizationSettingsLive,
  KeyLifecycleLive,
  RefsLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        MailLive,
        DocumentsFeatureLive.pipe(Layer.provide(DocumentContentStoreLive))
      )
    ),
    Layer.provideMerge(ChatLive),
    Layer.provideMerge(AiLive),
    Layer.provideMerge(
      SendChecksLive.pipe(
        Layer.provide(
          Layer.mergeAll(
            GoogleWebRiskLive.pipe(Layer.provide(WebRiskConfigLive)),
            RampConfigLive
          )
        )
      )
    ),
    Layer.provideMerge(
      GooglePostmasterLive.pipe(Layer.provide(PostmasterConfigLive))
    ),
    Layer.provideMerge(AutumnBillingLive.pipe(Layer.provide(AutumnConfigLive))),
    Layer.provideMerge(MailProviderLive)
  )
).pipe(Layer.provideMerge(BrandedInfrastructureLive));

export const main = Layer.launch(
  Layer.mergeAll(
    HttpServerLive,
    WorkerLive,
    GrantFollowUpsLive,
    DocumentWorkerLive
  )
).pipe(
  Effect.provide(AppLive),
  Effect.scoped,
  Effect.provide(RedactedLoggerLive)
);
