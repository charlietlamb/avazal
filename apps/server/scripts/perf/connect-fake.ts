import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { mailAccount, user } from "@avazal/db/schema";
import {
  browserSession,
  signUpWithOrganization,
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
  yield* signUpWithOrganization(session, `${slug}@acme.test`);
  yield* Effect.promise(async () => {
    const started = await session.post("/api/auth/oauth2/link", {
      providerId: "gmail",
      callbackURL: `${webUrl}/inbox`,
    });
    const { url } = (await started.json()) as { url: string };
    const state = new URL(url).searchParams.get("state") ?? "";
    await session.get(
      `/api/auth/oauth2/callback/gmail?code=${slug}&state=${state}`
    );
  });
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
