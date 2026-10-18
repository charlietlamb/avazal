import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfig } from "@avazal/db/config";
import { migrationsFolder } from "@avazal/db/migrations";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Config, Effect, Layer, Random, Redacted } from "effect";
import { Client } from "pg";

export const TEST_DATABASE_PREFIX = "test_";

export const adminDatabaseUrl = Config.string("TEST_DATABASE_URL").pipe(
  Config.withDefault("postgres://postgres:postgres@127.0.0.1:5433/postgres")
);

export const adminQuery = (url: string, sql: string) =>
  Effect.promise(async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      return (await client.query(sql)).rows;
    } finally {
      await client.end();
    }
  });

const databaseUrl = (adminUrl: string, name: string) => {
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  return url.toString();
};

const TestDatabaseConfig = Layer.scoped(
  DatabaseConfig,
  Effect.gen(function* () {
    const adminUrl = yield* adminDatabaseUrl;
    const suffix = yield* Random.nextIntBetween(0, 2 ** 31);
    const name = `${TEST_DATABASE_PREFIX}${suffix.toString(36)}`;
    yield* Effect.acquireRelease(
      adminQuery(adminUrl, `CREATE DATABASE "${name}"`),
      () =>
        adminQuery(adminUrl, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
    );
    return { url: Redacted.make(databaseUrl(adminUrl, name)) };
  })
);

const Migrated = Layer.effectDiscard(
  Effect.flatMap(Database, (db) =>
    Effect.promise(() => migrate(db, { migrationsFolder }))
  )
);

export const TestDatabase = Migrated.pipe(
  Layer.provideMerge(DatabaseLive),
  Layer.provideMerge(TestDatabaseConfig)
);
