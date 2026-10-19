import { Auth, AuthLive } from "@avazal/auth";
import { AuthConfigLive } from "@avazal/auth/config";
import { OrganizationSeeder } from "@avazal/auth/organization-seeder";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import {
  AccountHooksLive,
  ConnectMailboxLive,
} from "@avazal/mail/connect-mailbox";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { Context, Effect, Layer } from "effect";
import { ServerConfig, ServerConfigLive } from "./config";
import { route } from "./routes";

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

const DatabaseLiveLayer = DatabaseLive.pipe(Layer.provide(DatabaseConfigLive));
const EmailLiveLayer = EmailLive.pipe(Layer.provide(EmailConfigLive));
const OrganizationSeederLive = Layer.succeed(OrganizationSeeder, {
  seed: async () => undefined,
});
const AccountHooksLayer = AccountHooksLive.pipe(
  Layer.provide(ConnectMailboxLive),
  Layer.provide(MailAccountsLive),
  Layer.provide(DatabaseLiveLayer)
);
const AuthLiveLayer = AuthLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      AuthConfigLive,
      DatabaseLiveLayer,
      EmailLiveLayer,
      OrganizationSeederLive,
      AccountHooksLayer
    )
  )
);

const AppLive = Layer.mergeAll(
  ServerConfigLive,
  DatabaseLiveLayer,
  EmailLiveLayer,
  AuthLiveLayer
);

export const main = Layer.launch(HttpServerLive).pipe(
  Effect.provide(AppLive),
  Effect.scoped
);
