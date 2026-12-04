import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { ListenerLive } from "@avazal/db-client/listener-live";
import { makeDatabase } from "@avazal/db-client/make-database";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Context, Layer } from "effect";
import { schema } from "./schema";

export class Database extends Context.Tag("@avazal/db/Database")<
  Database,
  NodePgDatabase<typeof schema>
>() {}

export const DatabaseLive = Layer.scoped(Database, makeDatabase(schema)).pipe(
  Layer.provideMerge(ListenerLive),
  Layer.provideMerge(DatabaseActivityLive)
);
