import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { LedgerEvent } from "../event";
import type { PageCursor, SearchQuery } from "../read";
import { selectEvent } from "./event-row";
import { makePage, type PageRow, readCursor } from "./page";
import { pageCursor, pageFilters, watermark } from "./read-filters";
import { blindTerms } from "./tokens";
import { visible } from "./visible";

export const searchStatement = (
  sql: PgClient.PgClient,
  org: string,
  secret: string,
  q: typeof SearchQuery.Type,
  cursor?: PageCursor
) => {
  const seq = watermark(sql, org, cursor);
  const terms = q.query ? blindTerms(secret, org, q.query) : [];
  const predicates = [
    visible(sql, org, q.query ? "correlated" : "reorderable"),
    ...pageFilters(sql, seq, q, cursor),
    ...(q.query
      ? [
          terms.length
            ? sql`e.search_terms @> ${`{${terms.join(",")}}`}::text[]`
            : sql`false`,
        ]
      : []),
    ...(q.source ? [sql`e.source_id = ${q.source}`] : []),
    ...(q.type ? [sql`e.type = ${q.type}`] : []),
    ...(q.typePrefix
      ? [sql`e.type LIKE ${`${q.typePrefix.replaceAll("_", "\\_")}%`}`]
      : []),
    ...(q.subject ? [sql`e.subject = ${q.subject}`] : []),
    ...(q.actor ? [sql`e.actor = ${q.actor}`] : []),
  ];
  return sql<PageRow<LedgerEvent>>`
    WITH hits AS MATERIALIZED (
      SELECT e.* FROM ledger.events e
      WHERE ${sql.and(predicates)}
      ORDER BY e.occurred_at DESC, e.id DESC
      LIMIT ${(q.limit ?? 25) + 1}
    )
    SELECT view.event || coalesce(identity.person, '{}'::jsonb) AS item,
           ${pageCursor(sql, seq)} AS cursor
    FROM hits e
    CROSS JOIN LATERAL (SELECT ${selectEvent(sql, q.format)}) view
    LEFT JOIN LATERAL (
      SELECT jsonb_build_object('person', jsonb_build_object('id', p.id, 'name', p.name)) AS person
      FROM ledger.identities i
      JOIN ledger.people p ON p.org_id = i.org_id AND p.id = i.person_id
      WHERE i.org_id = e.org_id AND i.actor = e.actor
    ) identity ON true
    ORDER BY e.occurred_at DESC, e.id DESC
  `;
};

export const makeSearch =
  (sql: PgClient.PgClient, secret: string) =>
  (org: string, query: typeof SearchQuery.Type) =>
    Effect.gen(function* () {
      const cursor = yield* readCursor(query.cursor);
      const rows = yield* searchStatement(sql, org, secret, query, cursor);
      return makePage(rows, query.limit ?? 25);
    });
