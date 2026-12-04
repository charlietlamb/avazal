import type { PgClient } from "@effect/sql-pg/PgClient";
import { Data, Effect } from "effect";

class IndexVariantFixtureMissing extends Data.TaggedError(
  "IndexVariantFixtureMissing"
)<{ readonly message: string }> {}

export const cloneIndexVariantFixture = (sql: PgClient) =>
  Effect.gen(function* () {
    const [extension] = yield* sql<{ readonly visible: boolean }>`
      SELECT EXISTS (
        SELECT 1 FROM pg_catalog.pg_opclass AS op
        JOIN pg_catalog.pg_am AS am ON am.oid = op.opcmethod
        WHERE am.amname = 'gin' AND op.opcname = 'gin_trgm_ops'
          AND pg_catalog.pg_opclass_is_visible(op.oid)
      ) AS visible
    `;
    if (!extension?.visible) {
      return yield* new IndexVariantFixtureMissing({
        message: "Install pg_trgm in the disposable benchmark database first.",
      });
    }

    yield* sql`
      CREATE TEMP TABLE ledger_spike_events ON COMMIT DROP AS
      SELECT seq, id, org_id, source_id, type, subject, actor, occurred_at,
        received_at, body - 'refs' AS body, search_terms
      FROM ledger.events ORDER BY seq
    `;
    yield* sql`
      CREATE TEMP TABLE ledger_spike_refs ON COMMIT DROP AS
      SELECT org_id, event_id, target, rel, basis FROM ledger.refs
    `;
    yield* sql`
      CREATE TEMP TABLE ledger_spike_json_events ON COMMIT DROP AS
      SELECT e.seq, e.id, e.org_id, e.source_id, e.type, e.subject, e.actor,
        e.occurred_at, e.received_at, CASE WHEN r.refs IS NULL THEN e.body
          ELSE jsonb_set(e.body, '{refs}', r.refs) END AS body, e.search_terms
      FROM pg_temp.ledger_spike_events AS e
      LEFT JOIN (
        SELECT org_id, event_id,
          jsonb_agg(jsonb_build_object('to', target, 'rel', rel, 'basis', basis)) AS refs
        FROM pg_temp.ledger_spike_refs GROUP BY org_id, event_id
      ) AS r ON r.org_id = e.org_id AND r.event_id = e.id
      ORDER BY e.seq
    `;
    yield* sql`
      CREATE UNIQUE INDEX ON pg_temp.ledger_spike_events (org_id, id)
    `;
    yield* sql`
      CREATE UNIQUE INDEX ON pg_temp.ledger_spike_json_events (org_id, id)
    `;
    yield* sql`
      CREATE UNIQUE INDEX ON pg_temp.ledger_spike_refs (org_id, event_id, target, rel, basis)
    `;
    yield* sql`ANALYZE pg_temp.ledger_spike_events`;
  });

export const sampleIndexVariants = (
  sql: PgClient,
  org: string,
  searchText?: string
) =>
  Effect.gen(function* () {
    const [sample] = yield* sql<{
      readonly basis: string;
      readonly events: number;
      readonly githubEvents: number;
      readonly occurredAtCorrelation: number | null;
      readonly orgEvents: number;
      readonly orgRefs: number;
      readonly refs: number;
      readonly rel: string;
      readonly searchText: string | null;
      readonly since: string;
      readonly target: string;
      readonly until: string;
    }>`
      WITH org_max AS (
        SELECT max(occurred_at) AS latest FROM pg_temp.ledger_spike_events
        WHERE org_id = ${org}
      ), high_fanout AS (
        SELECT target, rel, basis FROM pg_temp.ledger_spike_refs WHERE org_id = ${org}
        GROUP BY target, rel, basis ORDER BY count(*) DESC, target, rel, basis LIMIT 1
      )
      SELECT target, rel, basis, latest::text AS until,
        (latest - interval '24 hours')::text AS since,
        (SELECT count(*)::int FROM pg_temp.ledger_spike_events) AS events,
        (SELECT count(*)::int FROM pg_temp.ledger_spike_refs) AS refs,
        (SELECT count(*)::int FROM pg_temp.ledger_spike_refs WHERE org_id = ${org}) AS "orgRefs",
        (SELECT count(*)::int FROM pg_temp.ledger_spike_events WHERE org_id = ${org}) AS "orgEvents",
        (SELECT count(*)::int FROM pg_temp.ledger_spike_events
          WHERE org_id = ${org} AND type LIKE 'github.%') AS "githubEvents",
        (SELECT correlation FROM pg_catalog.pg_stats
          WHERE tablename = 'ledger_spike_events' AND attname = 'occurred_at'
            AND schemaname = (SELECT nspname FROM pg_catalog.pg_namespace
              WHERE oid = pg_my_temp_schema())) AS "occurredAtCorrelation",
        coalesce(${searchText?.trim() || null}::text, (
          SELECT lower((regexp_match(body->>'title', '[[:alpha:]]{4,}'))[1])
          FROM pg_temp.ledger_spike_events
          WHERE org_id = ${org} AND body->>'title' ~ '[[:alpha:]]{4,}'
          ORDER BY occurred_at DESC, id DESC LIMIT 1
        )) AS "searchText"
      FROM org_max CROSS JOIN high_fanout
    `;

    if (!(sample?.orgEvents && sample.githubEvents && sample.searchText)) {
      return yield* new IndexVariantFixtureMissing({
        message:
          "Index benchmarks need synthetic plaintext, GitHub events and refs in the selected org.",
      });
    }
    return { ...sample, org, searchText: sample.searchText };
  });
