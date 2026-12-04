import type { PgClient } from "@effect/sql-pg";

export const dataset = (
  sql: PgClient.PgClient,
  org: string,
  includeBench = false
) =>
  sql<{
    readonly events: number;
    readonly hotOrgEvents: number;
    readonly eventBytes: number;
    readonly refBytes: number;
  }>`
    SELECT count(*)::int AS events,
      count(*) FILTER (WHERE org_id = ${org})::int AS "hotOrgEvents",
      pg_total_relation_size('ledger.events')::float8 AS "eventBytes",
      pg_total_relation_size('ledger.refs')::float8 AS "refBytes"
    FROM ledger.events
    ${includeBench ? sql`` : sql`WHERE dedupe_key NOT LIKE 'bench-%'`}
  `;
