import type { PgClient } from "@effect/sql-pg";
import type { PageCursor } from "../read";

export const watermark = (
  sql: PgClient.PgClient,
  org: string,
  cursor?: PageCursor
) =>
  cursor
    ? sql`${cursor.asOfSeq}::bigint`
    : sql`COALESCE((SELECT seq FROM ledger.watermarks WHERE org_id = ${org}), 0)`;

export const pageFilters = (
  sql: PgClient.PgClient,
  seq: ReturnType<typeof watermark>,
  range: { readonly from?: string; readonly to?: string },
  cursor?: PageCursor
) => [
  sql`e.seq <= ${seq}`,
  ...(range.from ? [sql`e.occurred_at >= ${range.from}::timestamptz`] : []),
  ...(range.to ? [sql`e.occurred_at < ${range.to}::timestamptz`] : []),
  ...(cursor
    ? [
        sql`(e.occurred_at, e.id) < (${cursor.occurredAt}::timestamptz, ${cursor.id}::text COLLATE "C")`,
      ]
    : []),
];

export const pageCursor = (
  sql: PgClient.PgClient,
  seq: ReturnType<typeof watermark>,
  alias = "e"
) => sql`jsonb_build_object(
  'occurredAt', to_char(${sql(alias)}.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
  'id', ${sql(alias)}.id, 'asOfSeq', ${seq}
)`;
