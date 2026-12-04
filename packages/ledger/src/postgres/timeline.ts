import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { PageCursor, TimelineQuery, TimelineResult } from "../read";
import { selectEvent } from "./event-row";
import { makePage, type PageRow, readCursor } from "./page";
import { pageCursor, pageFilters, watermark } from "./read-filters";
import { visible } from "./visible";

type Item = (typeof TimelineResult.Type)["items"][number];

export const timelineStatement = (
  sql: PgClient.PgClient,
  org: string,
  q: typeof TimelineQuery.Type,
  cursor?: PageCursor
) => {
  const seq = watermark(sql, org, cursor);
  return sql<PageRow<Item>>`
    WITH touches AS MATERIALIZED (
      SELECT DISTINCT ON (event.subject) event.subject, event.occurred_at, event.id
      FROM ledger.identities i
      CROSS JOIN LATERAL (
        SELECT e.subject, e.occurred_at, e.id
        FROM ledger.events e WHERE e.actor = i.actor AND ${visible(sql, org)}
        AND ${sql.and(pageFilters(sql, seq, q))}
        OFFSET 0
      ) event
      WHERE i.org_id = ${org} AND i.person_id = ${q.person}
      ORDER BY event.subject, event.occurred_at DESC, event.id DESC
    ), page AS MATERIALIZED (
      SELECT * FROM touches
      ${
        cursor
          ? sql`WHERE (occurred_at,id) < (${cursor.occurredAt}::timestamptz, ${cursor.id}::text COLLATE "C")`
          : sql``
      }
      ORDER BY occurred_at DESC, id DESC
      LIMIT ${(q.limit ?? 25) + 1}
    )
    SELECT jsonb_build_object('ref', picked.subject, 'latest', state.event) AS item,
           ${pageCursor(sql, seq, "picked")} AS cursor
    FROM page picked
    CROSS JOIN LATERAL (
      SELECT ${selectEvent(sql, q.format)}
      FROM ledger.events e WHERE e.subject = picked.subject AND ${visible(sql, org)}
      AND ${sql.and(pageFilters(sql, seq, { to: q.to }))}
      ORDER BY e.occurred_at DESC, e.id DESC
      LIMIT 1
    ) state
    ORDER BY picked.occurred_at DESC, picked.id DESC
  `;
};

export const makeTimeline =
  (sql: PgClient.PgClient) => (org: string, query: typeof TimelineQuery.Type) =>
    Effect.gen(function* () {
      const cursor = yield* readCursor(query.cursor);
      const rows = yield* timelineStatement(sql, org, query, cursor);
      return makePage(rows, query.limit ?? 25);
    });
