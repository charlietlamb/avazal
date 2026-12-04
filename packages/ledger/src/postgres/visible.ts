import type { PgClient } from "@effect/sql-pg";

export const visible = (
  sql: PgClient.PgClient,
  orgId: string,
  sourceCheck: "correlated" | "reorderable" = "reorderable"
) => sql`
  e.org_id = ${orgId} AND EXISTS (
    SELECT 1 FROM ledger.sources s
    WHERE s.org_id = e.org_id AND s.id = e.source_id AND s.enabled
    ${sourceCheck === "correlated" ? sql`OFFSET 0` : sql``}
  )
`;
