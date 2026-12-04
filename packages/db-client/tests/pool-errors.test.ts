import { describe, expect, test } from "bun:test";
import { Effect, Layer, Logger, Redacted } from "effect";
import { DatabaseActivityLive } from "../src/database-activity";
import { DatabaseConfig } from "../src/database-config";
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
});
