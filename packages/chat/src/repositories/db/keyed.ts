import { type SQL, type SQLWrapper, sql } from "drizzle-orm";

export const keyed = (
  columns: readonly SQLWrapper[],
  tuples: readonly (readonly string[])[]
): SQL =>
  sql`(${sql.join([...columns], sql`, `)}) in (select * from unnest(${sql.join(
    columns.map(
      (_, index) =>
        sql`${sql.param(tuples.map((tuple) => tuple[index]))}::text[]`
    ),
    sql`, `
  )}))`;
