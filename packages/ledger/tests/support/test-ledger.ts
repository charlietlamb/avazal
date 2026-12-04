import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  LedgerDatabase,
  LedgerDatabaseLive,
} from "../../src/db/ledger-database";
import { LedgerMigrated } from "../../src/db/ledger-migrated";

const AccountsTables = Layer.effectDiscard(
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(async () => {
      const statements = await generateMigration(
        generateDrizzleJson({}),
        generateDrizzleJson({ session, user })
      );
      for (const statement of statements) {
        await db.execute(sql.raw(statement));
      }
    })
  )
);

export const TestLedger = LedgerMigrated.pipe(
  Layer.provideMerge(AccountsTables),
  Layer.provideMerge(LedgerDatabaseLive),
  Layer.provideMerge(TestDatabaseConfig)
);
