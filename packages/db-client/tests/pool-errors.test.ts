import { describe, expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer, Logger, Redacted } from "effect";
import { DatabaseActivityLive } from "../src/database-activity";
import { DatabaseConfig, DatabaseConfigLive } from "../src/database-config";
import { makeDatabase } from "../src/make-database";

const dependencies = Layer.merge(
  Layer.succeed(DatabaseConfig, {
    url: Redacted.make("postgres://localhost:1/unused"),
    poolMax: 30,
  }),
  DatabaseActivityLive
);

const pgPool = Effect.map(makeDatabase({}), (db) => db.$client);

describe("database pool", () => {
  test("logs an idle client error instead of crashing the process", async () => {
    const messages: unknown[] = [];
    const capture = Logger.replace(
      Logger.defaultLogger,
      Logger.make(({ message }) => {
        messages.push(message);
      })
    );

    await Effect.gen(function* () {
      const pool = yield* pgPool;
      pool.emit("error", new Error("terminating connection"));
      yield* Effect.yieldNow();
    }).pipe(
      Effect.provide(dependencies),
      Effect.provide(capture),
      Effect.scoped,
      Effect.runPromise
    );

    expect(messages.flat()).toContain("Database.pool idle client error");
  });

  test("sizes the pool from config", async () => {
    const max = await pgPool.pipe(
      Effect.map((pool) => pool.options.max),
      Effect.provide(dependencies),
      Effect.scoped,
      Effect.runPromise
    );

    expect(max).toBe(30);
  });

  test("names its connections after the build revision", async () => {
    const name = await pgPool.pipe(
      Effect.map((pool) => pool.options.application_name),
      Effect.provide(Layer.merge(DatabaseConfigLive, DatabaseActivityLive)),
      Effect.withConfigProvider(
        ConfigProvider.fromMap(
          new Map([
            ["DATABASE_URL", "postgres://localhost:1/unused"],
            ["BUILD_REVISION", "c8230d628e41b973d081c535d93cd80bb62bb090"],
          ])
        )
      ),
      Effect.scoped,
      Effect.runPromise
    );

    expect(name).toBe("c8230d628e41b973d081c535d93cd80bb62bb090");
  });
});
