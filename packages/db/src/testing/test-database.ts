import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Effect, Layer } from "effect";
import { Database, DatabaseLive } from "../client";
import { migrationsFolder } from "../migrations";

const Migrated = Layer.effectDiscard(
  Effect.flatMap(Database, (db) =>
    Effect.promise(() => migrate(db, { migrationsFolder }))
  )
);

export const TestDatabase = Migrated.pipe(
  Layer.provideMerge(DatabaseLive),
  Layer.provideMerge(TestDatabaseConfig)
);
