import type { PgClient } from "@effect/sql-pg";
import { Clock, Effect } from "effect";
import type { EventInput } from "../event";
import type { WriteResult } from "../read";
import type { AppendOptions } from "../store";
import { selectEvent } from "./event-row";
import { normalize } from "./normalize";

type WriteItem = (typeof WriteResult.Type)["items"][number];
type Normalized = Extract<
  ReturnType<typeof normalize>,
  { kind: "ready" }
>["row"];
type Input = Normalized & { readonly ord: number };

export const lockWatermark = (sql: PgClient.PgClient, org: string) =>
  Effect.gen(function* () {
    yield* sql`INSERT INTO ledger.watermarks (org_id) VALUES (${org}) ON CONFLICT DO NOTHING`;
    yield* sql`SELECT seq FROM ledger.watermarks WHERE org_id = ${org} FOR UPDATE`;
  });

export const appendStatement = (
  sql: PgClient.PgClient,
  org: string,
  source: string,
  input: readonly Input[]
) =>
  sql`
    WITH batch AS MATERIALIZED (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(input)}::jsonb) AS i (
        ord int, id text, actor text, body jsonb, dedupe_key text, fingerprint text,
        occurred_at timestamptz, received_at timestamptz, refs jsonb,
        search_terms text[], subject text, time_source text, type text
      )
    ), fresh AS (
      INSERT INTO ledger.events (
        id, org_id, source_id, actor, body, dedupe_key, fingerprint,
        occurred_at, received_at, search_terms, subject, time_source, type
      )
      SELECT id, ${org}, ${source}, actor, body, dedupe_key, fingerprint,
             occurred_at, received_at, search_terms, subject, time_source, type
      FROM batch ORDER BY ord
      ON CONFLICT (org_id, source_id, dedupe_key) DO NOTHING
      RETURNING id, seq
    ), linked AS (
      INSERT INTO ledger.refs (org_id, event_id, target, rel, basis)
      SELECT ${org}, fresh.id, r.target, r.rel, r.basis
      FROM fresh JOIN batch USING (id)
      CROSS JOIN LATERAL jsonb_to_recordset(batch.refs) AS r(target text, rel text, basis text)
      ON CONFLICT DO NOTHING
    )
    UPDATE ledger.watermarks
    SET seq = (SELECT max(seq) FROM fresh)
    WHERE org_id = ${org} AND EXISTS (SELECT 1 FROM fresh)
  `;

const resultRows = (
  sql: PgClient.PgClient,
  org: string,
  source: string,
  input: readonly Input[],
  detailed: boolean
) =>
  sql<{ ord: number; item: WriteItem }>`
    SELECT i.ord, CASE
      WHEN i.fingerprint <> stored.fingerprint THEN
        jsonb_build_object('status', 'rejected', 'reason', 'Idempotency key conflicts with an existing event')
      ELSE jsonb_build_object(
        'status', CASE WHEN i.id = stored.id THEN 'created' ELSE 'duplicate' END,
        'event', stored.event
      ) END AS item
    FROM jsonb_to_recordset(${JSON.stringify(input.map(({ ord, id, dedupe_key, fingerprint }) => ({ ord, id, dedupe_key, fingerprint })))}::jsonb) AS i(ord int, id text, dedupe_key text, fingerprint text)
    JOIN LATERAL (
      SELECT e.id, e.fingerprint, ${selectEvent(sql, detailed ? "detailed" : "concise")}
      FROM ledger.events e WHERE e.org_id = ${org} AND e.source_id = ${source}
      AND e.dedupe_key = i.dedupe_key
    ) stored ON true
  `;

export const makeAppend =
  (sql: PgClient.PgClient, secret: string) =>
  (
    org: string,
    source: string,
    inputs: readonly EventInput[],
    options?: AppendOptions
  ) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const items: WriteItem[] = [];
      const batch: Input[] = [];
      for (const [ord, input] of inputs.entries()) {
        const event = normalize(input, org, secret, now, options?.bases?.[ord]);
        if (event.kind === "rejected") {
          items[ord] = { status: "rejected", reason: event.reason };
        } else {
          batch.push({ ...event.row, ord });
        }
      }
      if (!batch.length) {
        return { items };
      }
      return yield* sql.withTransaction(
        Effect.gen(function* () {
          yield* lockWatermark(sql, org);
          yield* sql`INSERT INTO ledger.sources (org_id, id) VALUES (${org}, ${source}) ON CONFLICT DO NOTHING`;
          const [sourceRow] = yield* sql<{ enabled: boolean }>`
          SELECT enabled FROM ledger.sources
          WHERE org_id = ${org} AND id = ${source} FOR SHARE
        `;
          if (!sourceRow?.enabled) {
            return {
              items: inputs.map(
                () =>
                  ({ status: "rejected", reason: "Source is paused" }) as const
              ),
            };
          }
          yield* appendStatement(sql, org, source, batch);
          for (const row of yield* resultRows(
            sql,
            org,
            source,
            batch,
            !options?.summaryOnly
          )) {
            items[row.ord] = row.item;
          }
          return { items };
        })
      );
    });
