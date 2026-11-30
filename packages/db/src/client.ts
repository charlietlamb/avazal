import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  Context,
  Effect,
  Layer,
  Redacted,
  Runtime,
  SubscriptionRef,
} from "effect";
import { Pool } from "pg";
import { DatabaseActivity, DatabaseActivityLive } from "./activity";
import { connectionOptions, DatabaseConfig } from "./config";
import { ListenerLive } from "./listen";
import { schema } from "./schema";

export class Database extends Context.Tag("@avazal/db/Database")<
  Database,
  NodePgDatabase<typeof schema>
>() {}

export const DatabaseLive = Layer.scoped(
  Database,
  Effect.gen(function* () {
    const config = yield* DatabaseConfig;
    const activity = yield* DatabaseActivity;
    const runtime = yield* Effect.runtime<never>();
    const pool = yield* Effect.acquireRelease(
      Effect.sync(() => {
        const created = new Pool({
          connectionString: Redacted.value(config.url),
          ...connectionOptions,
          max: config.poolMax,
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
        created.on("acquire", () =>
          Runtime.runSync(runtime)(
            SubscriptionRef.update(activity, (count) => count + 1)
          )
        );
        return created;
      }),
      (pool) => Effect.promise(() => pool.end())
    );

    return drizzle(pool, { schema });
  })
).pipe(
  Layer.provideMerge(ListenerLive),
  Layer.provideMerge(DatabaseActivityLive)
);
