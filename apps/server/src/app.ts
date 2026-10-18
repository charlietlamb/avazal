import { Auth } from "@avazal/auth";
import { AuthConfigLive } from "@avazal/auth/config";
import { OrganizationSeeder } from "@avazal/auth/organization-seeder";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { GmailConfigLive } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/quota";
import { JobQueueConfigLive, JobQueueSqs, SqsClientLive } from "@avazal/jobs";
import { FetchHttpClient } from "@effect/platform";
import { Context, Effect, Layer } from "effect";
import { ServerConfig, ServerConfigLive } from "./config";
import { MailLive } from "./mail-live";
import { route } from "./routes";
import { WorkerLive } from "./worker/worker-live";

export class HttpServer extends Context.Tag("@avazal/server/HttpServer")<
  HttpServer,
  Bun.Server<unknown>
>() {}

const HttpServerLive = Layer.scoped(
  HttpServer,
  Effect.gen(function* () {
    const config = yield* ServerConfig;
    const auth = yield* Auth;
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          fetch: (request) => route(request, auth),
          hostname: config.host,
          port: config.port,
        })
      ),
      (server) => Effect.sync(() => server.stop(true))
    );

    yield* Effect.logInfo(
      `server listening on http://${config.host}:${server.port}`
    );

    return server;
  })
);

const InfrastructureLive = Layer.mergeAll(
  DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)),
  EmailLive.pipe(Layer.provide(EmailConfigLive)),
  AuthConfigLive,
  GmailConfigLive,
  GmailQuotaLive,
  FetchHttpClient.layer,
  JobQueueSqs.pipe(
    Layer.provide(Layer.mergeAll(SqsClientLive, JobQueueConfigLive))
  ),
  Layer.succeed(OrganizationSeeder, { seed: async () => undefined })
);

const AppLive = Layer.mergeAll(ServerConfigLive, MailLive).pipe(
  Layer.provideMerge(InfrastructureLive)
);

export const main = Layer.launch(Layer.merge(HttpServerLive, WorkerLive)).pipe(
  Effect.provide(AppLive),
  Effect.scoped
);
