import { describe, expect, test } from "bun:test";
import { Effect, Layer, Logger, Redacted } from "effect";
import { Pool } from "pg";
import { Database, DatabaseLive } from "../src/client";
import { DatabaseConfig } from "../src/config";

const config = Layer.succeed(DatabaseConfig, {
  url: Redacted.make("postgres://localhost:1/unused"),
  poolMax: 30,
});

const pgPool = Effect.flatMap(Database, (db) => {
  const pool: unknown = Reflect.get(db, "$client");
  return pool instanceof Pool
    ? Effect.succeed(pool)
    : Effect.die("Database is not backed by a pg Pool");
});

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
      Effect.provide(DatabaseLive.pipe(Layer.provide(config))),
      Effect.provide(capture),
      Effect.scoped,
      Effect.runPromise
    );

    expect(messages.flat()).toContain("Database.pool idle client error");
  });

  test("sizes the pool from config", async () => {
    const max = await pgPool.pipe(
      Effect.map((pool) => pool.options.max),
      Effect.provide(DatabaseLive.pipe(Layer.provide(config))),
      Effect.scoped,
      Effect.runPromise
    );

    expect(max).toBe(30);
  });
});
