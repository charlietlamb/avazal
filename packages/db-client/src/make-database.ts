import { drizzle } from "drizzle-orm/node-postgres";
import { Effect, Redacted, Runtime, SubscriptionRef } from "effect";
import { Pool } from "pg";
import { connectionOptions } from "./connection-options";
import { DatabaseActivity } from "./database-activity";
import { DatabaseConfig } from "./database-config";

const acquirePool = Effect.gen(function* () {
  const config = yield* DatabaseConfig;
  const activity = yield* DatabaseActivity;
  const runtime = yield* Effect.runtime<never>();
  return yield* Effect.acquireRelease(
    Effect.sync(() => {
      const created = new Pool({
        connectionString: Redacted.value(config.url),
        ...connectionOptions,
        max: config.poolMax,
        application_name: config.applicationName,
        idleTimeoutMillis: 30_000,
        query_timeout: 60_000,
      });
      created.on("error", (error) =>
        Runtime.runFork(runtime)(
          Effect.logWarning("Database.pool idle client error").pipe(
            Effect.annotateLogs({ error: String(error) })
          )
        )
      );
      created.on("connect", (client) => {
        client.query("set jit = off").catch(() => undefined);
      });
      created.on("acquire", () =>
        Runtime.runSync(runtime)(
          SubscriptionRef.update(activity, (count) => count + 1)
        )
      );
      return created;
    }),
    (pool) => Effect.promise(() => pool.end())
  );
});

export const makeDatabase = <TSchema extends Record<string, unknown>>(
  schema: TSchema
) => Effect.map(acquirePool, (pool) => drizzle(pool, { schema }));
