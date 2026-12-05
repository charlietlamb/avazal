import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  type PgTableFn,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

export const dataKeyTable = <S extends string | undefined>(
  table: PgTableFn<S>
) =>
  table(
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
    (columns) => [
      unique("data_keys_scope_version_key").on(columns.scope, columns.version),
      uniqueIndex("data_keys_current_idx")
        .on(columns.scope)
        .where(
          sql`${columns.retiredAt} is null and ${columns.destroyedAt} is null`
        ),
      index("data_keys_retired_idx")
        .on(columns.retiredAt)
        .where(
          sql`${columns.retiredAt} is not null and ${columns.destroyedAt} is null`
        ),
    ]
  );

export type DataKeyTable = ReturnType<typeof dataKeyTable<string | undefined>>;
