import { sql } from "drizzle-orm";
import { check, type PgColumn } from "drizzle-orm/pg-core";

export const oneOf = (
  name: string,
  column: PgColumn,
  values: readonly string[]
) =>
  check(
    name,
    sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`
  );
