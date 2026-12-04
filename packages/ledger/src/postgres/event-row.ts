import type { PgClient } from "@effect/sql-pg";

export const selectEvent = (
  sql: PgClient.PgClient,
  format?: "concise" | "detailed"
) => sql`(
  jsonb_build_object(
    'id', e.id, 'seq', e.seq, 'organizationId', e.org_id,
    'sourceId', e.source_id, 'type', e.type, 'subject', e.subject,
    'occurredAt', to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'receivedAt', to_char(e.received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'timeSource', e.time_source, 'dedupeKey', e.dedupe_key
  )
  || CASE WHEN e.actor IS NOT NULL THEN jsonb_build_object('actor', e.actor) ELSE '{}'::jsonb END
  || ${
    format === "detailed"
      ? sql`e.body || jsonb_build_object('refs', coalesce((
      SELECT jsonb_agg(jsonb_build_object('to', r.target, 'rel', r.rel) ORDER BY r.target, r.rel, r.basis)
      FROM ledger.refs r WHERE r.org_id = e.org_id AND r.event_id = e.id
    ), '[]'::jsonb))`
      : sql`jsonb_build_object('title', e.body -> 'title')`
  }
) AS event`;
