import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { Database, DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { mailAccount, user } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";
import { TEST_OWNER } from "../../src/dev/seed/people";

const SeedLive = ContactProjectionLive.pipe(
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const program = Effect.gen(function* () {
  const db = yield* Database;
  const projection = yield* ContactProjection;
  const accounts = yield* Effect.promise(() =>
    db
      .select({ id: mailAccount.id })
      .from(mailAccount)
      .innerJoin(user, eq(user.id, mailAccount.userId))
      .where(eq(user.email, TEST_OWNER.email))
  );
  const counts = yield* Effect.forEach(accounts, ({ id }) =>
    projection.backfill(id)
  );
  yield* Console.log(
    `projected ${counts.reduce((sum, count) => sum + count, 0)} threads into contacts for ${TEST_OWNER.email}`
  );
});

BunRuntime.runMain(program.pipe(Effect.provide(SeedLive)));
