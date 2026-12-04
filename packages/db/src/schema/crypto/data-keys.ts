import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const dataKey = pgTable(
  "data_keys",
  {
    id: uuid("id").primaryKey(),
    scope: text("scope").notNull(),
    version: integer("version").notNull(),
    wrappedKey: bytea("wrapped_key"),
    kmsKeyId: text("kms_key_id").notNull(),
    sealsReserved: bigint("seals_reserved", { mode: "number" })
      .notNull()
      .default(0),
    createdAt: instant("created_at").notNull(),
    retiredAt: instant("retired_at"),
    destroyedAt: instant("destroyed_at"),
  },
  (table) => [
    unique("data_keys_scope_version_key").on(table.scope, table.version),
    uniqueIndex("data_keys_current_idx")
      .on(table.scope)
      .where(sql`${table.retiredAt} is null and ${table.destroyedAt} is null`),
    index("data_keys_retired_idx")
      .on(table.retiredAt)
      .where(
        sql`${table.retiredAt} is not null and ${table.destroyedAt} is null`
      ),
  ]
);
