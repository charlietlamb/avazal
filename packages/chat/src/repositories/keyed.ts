import { type SQL, type SQLWrapper, sql } from "drizzle-orm";

export const keyed = (
  columns: readonly SQLWrapper[],
  tuples: readonly (readonly unknown[])[]
): SQL =>
  sql`(${sql.join([...columns], sql`, `)}) in (${sql.join(
    tuples.map(
      (tuple) =>
        sql`(${sql.join(
          tuple.map((value) => sql`${value}`),
          sql`, `
        )})`
    ),
    sql`, `
  )})`;
