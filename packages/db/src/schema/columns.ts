import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  type PgColumn,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const organizationId = () => text("organization_id").notNull();

export const instant = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

export const sameTenant = (
  name: string,
  columns: [PgColumn, ...PgColumn[]],
  foreignColumns: [PgColumn, ...PgColumn[]]
) => foreignKey({ name, columns, foreignColumns }).onDelete("cascade");

export const oneOf = (
  name: string,
  column: PgColumn,
  values: readonly string[]
) =>
  check(
    name,
    sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`
  );
