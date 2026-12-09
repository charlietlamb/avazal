import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { ListenerLive } from "@avazal/db-client/listener-live";
import { makeDatabase } from "@avazal/db-client/make-database";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Context, Effect, Layer } from "effect";
import type { Pool } from "pg";
import { schema } from "./schema";

export class Database extends Context.Tag("@avazal/db/Database")<
  Database,
  NodePgDatabase<typeof schema>
>() {}

export class DatabasePool extends Context.Tag("@avazal/db/DatabasePool")<
  DatabasePool,
  Pool
>() {}

export const DatabaseLive = Layer.scopedContext(
  Effect.map(makeDatabase(schema), (db) =>
    Context.add(Context.make(Database, db), DatabasePool, db.$client)
  )
).pipe(
  Layer.provideMerge(ListenerLive),
  Layer.provideMerge(DatabaseActivityLive)
);
