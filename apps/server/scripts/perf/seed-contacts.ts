import {
  ContactProjection,
  ContactProjectionLive,
} from "@avazal/contacts/services/contact-projection";
import { CryptoLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { mailAccount, user } from "@avazal/db/schema";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { BunRuntime } from "@effect/platform-bun";
import { eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";
import { TEST_OWNER } from "../../src/dev/seed/people";

const SeedLive = ContactProjectionLive.pipe(
  Layer.provideMerge(CryptoLive),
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
