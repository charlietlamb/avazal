import { oauthTables } from "@avazal/accounts/tables/oauth";
import {
  migrationsFolder,
  migrationsTable,
} from "@avazal/ledger/db/migrations";
import { pushSchema } from "drizzle-kit/api";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pgTable } from "drizzle-orm/pg-core";
import { Effect, Layer, Struct } from "effect";
import { AuthDatabase, authSchema } from "../../src/auth/auth-database";

const publicTables = {
  ...Struct.pick(
    authSchema,
    "account",
    "invitation",
    "member",
    "organization",
    "session",
    "user",
    "verification"
  ),
  ...oauthTables(pgTable),
};

export const AuthTables = Layer.effectDiscard(
  Effect.flatMap(AuthDatabase, (db) =>
    Effect.promise(async () => {
      const workspace = await pushSchema(
        publicTables,
        drizzle({ client: db.$client })
      );
      await workspace.apply();
      await migrate(db, { migrationsFolder, ...migrationsTable });
    })
  )
);
