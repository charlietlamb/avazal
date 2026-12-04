import { Database, DatabaseLive } from "@avazal/db/client";
import { mailAccount, user } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import {
  browserSession,
  linkGmail,
  signUp,
} from "@avazal/testing/auth-session";
import { eq } from "drizzle-orm";
import { Config, Console, Effect, Layer } from "effect";

const slug = process.argv[2] ?? "perf";

const program = Effect.gen(function* () {
  const serverUrl = yield* Config.string("BETTER_AUTH_URL");
  const webUrl = yield* Config.string("WEB_URL");
  const session = browserSession(
    (request) => fetch(request),
    serverUrl,
    webUrl
  );
  yield* signUp(session, `${slug}@acme.test`);
  yield* linkGmail(session, `${webUrl}/inbox`, slug);
  const db = yield* Database;
  const [row] = yield* Effect.promise(() =>
    db
      .select({ id: mailAccount.id })
      .from(mailAccount)
      .innerJoin(user, eq(user.id, mailAccount.userId))
      .where(eq(user.email, `${slug}@acme.test`))
  );
  if (!row) {
    return yield* Effect.die("linking created no mailbox");
  }
  yield* Console.log(row.id);
});

Effect.runPromise(
  program.pipe(
    Effect.provide(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive))),
    Effect.scoped
  )
);
