import { sql } from "drizzle-orm";

export const textArray = (values: readonly string[]) =>
  sql`${sql.param(values)}::text[]`;

export const int8Array = (values: readonly number[]) =>
  sql`${sql.param(values)}::int8[]`;
