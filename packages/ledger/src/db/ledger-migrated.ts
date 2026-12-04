import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Effect, Layer } from "effect";
import { LedgerDatabase } from "./ledger-database";
import { migrationsFolder, migrationsTable } from "./migrations";

export const migrateLedger = Effect.flatMap(LedgerDatabase, (db) =>
  Effect.promise(() => migrate(db, { migrationsFolder, ...migrationsTable }))
).pipe(Effect.withSpan("LedgerDatabase.migrate"));

export const LedgerMigrated = Layer.effectDiscard(migrateLedger);
