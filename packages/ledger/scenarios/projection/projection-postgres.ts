import type { PgClient } from "@effect/sql-pg";
import { Effect, Schema } from "effect";
import {
  isHumanLink,
  LinkRecords,
  type LinkWrite,
  makeLinkRecord,
  type ProjectedEvent,
  ProjectedEvents,
} from "./projection-schema";

export const initializeProjection = (pg: PgClient.PgClient, run: string) =>
  pg.withTransaction(
    Effect.gen(function* () {
      yield* pg`SELECT pg_advisory_xact_lock(hashtextextended('ledger_scenario_projection', 0))`;
      yield* pg`CREATE SCHEMA IF NOT EXISTS ledger_scenario_projection`;
      yield* pg`
        CREATE TABLE IF NOT EXISTS ledger_scenario_projection.runs (
          run_id text PRIMARY KEY,
          revision bigint NOT NULL DEFAULT 0
        )
      `;
      yield* pg`
        CREATE TABLE IF NOT EXISTS ledger_scenario_projection.event_journal (
          run_id text NOT NULL REFERENCES ledger_scenario_projection.runs (run_id),
          revision bigint NOT NULL,
          event_id text NOT NULL,
          body jsonb NOT NULL,
          PRIMARY KEY (run_id, event_id),
          UNIQUE (run_id, revision)
        )
      `;
      yield* pg`
        CREATE TABLE IF NOT EXISTS ledger_scenario_projection.link_journal (
          run_id text NOT NULL REFERENCES ledger_scenario_projection.runs (run_id),
          revision bigint NOT NULL,
          ordinal integer NOT NULL,
          link_key text NOT NULL,
          is_human boolean NOT NULL,
          body jsonb NOT NULL,
          PRIMARY KEY (run_id, revision, ordinal)
        )
      `;
      yield* pg`
        CREATE INDEX IF NOT EXISTS scenario_link_winners
        ON ledger_scenario_projection.link_journal
          (run_id, link_key, is_human DESC, revision DESC, ordinal DESC)
      `;
      yield* pg`
        INSERT INTO ledger_scenario_projection.runs (run_id)
        VALUES (${run}) ON CONFLICT DO NOTHING
      `;
    })
  );

export const projectionPostgres = (pg: PgClient.PgClient, run: string) => {
  const readRevision = (lock = false) =>
    pg<{ revision: string }>`
      SELECT revision FROM ledger_scenario_projection.runs
      WHERE run_id = ${run} ${lock ? pg`FOR UPDATE` : pg``}
    `.pipe(Effect.map((rows) => Number(rows[0]?.revision ?? 0)));

  const advance = () =>
    pg<{ revision: string }>`
      UPDATE ledger_scenario_projection.runs SET revision = revision + 1
      WHERE run_id = ${run} RETURNING revision
    `.pipe(Effect.map((rows) => Number(rows[0]?.revision)));

  const insertLinks = (revision: number, links: readonly LinkWrite[]) =>
    links.length === 0
      ? Effect.void
      : pg`
        INSERT INTO ledger_scenario_projection.link_journal
          (run_id, revision, ordinal, link_key, is_human, body)
        SELECT ${run}, ${revision}, ordinal, link_key, is_human, body
        FROM jsonb_to_recordset(${JSON.stringify(
          links.map((link, ordinal) => {
            const body = makeLinkRecord(link, revision);
            return {
              ordinal,
              link_key: body.key,
              is_human: isHumanLink(body),
              body,
            };
          })
        )}::jsonb) AS batch (ordinal integer, link_key text, is_human boolean, body jsonb)
      `.pipe(Effect.asVoid);

  return {
    readRevision,
    recordEvent: (event: ProjectedEvent, links: readonly LinkWrite[]) =>
      pg.withTransaction(
        Effect.gen(function* () {
          const current = yield* readRevision(true);
          const stored = yield* pg`
            INSERT INTO ledger_scenario_projection.event_journal
              (run_id, revision, event_id, body)
            VALUES (${run}, ${current + 1}, ${event.id}, ${pg.json(event)})
            ON CONFLICT (run_id, event_id) DO NOTHING
            RETURNING event_id
          `;
          if (!stored.length) {
            return current;
          }
          const revision = yield* advance();
          yield* insertLinks(revision, links);
          return revision;
        })
      ),
    appendLinks: (links: readonly LinkWrite[]) =>
      links.length === 0
        ? readRevision()
        : pg.withTransaction(
            Effect.gen(function* () {
              const revision = yield* advance();
              yield* insertLinks(revision, links);
              return revision;
            })
          ),
    readEvents: (asOf: number) =>
      pg<{ body: unknown }>`
        SELECT body FROM ledger_scenario_projection.event_journal
        WHERE run_id = ${run} AND revision <= ${asOf}
      `.pipe(
        Effect.flatMap((rows) =>
          Schema.decodeUnknown(ProjectedEvents)(rows.map(({ body }) => body))
        )
      ),
    readLinks: (asOf: number, history: boolean) =>
      pg<{ body: unknown }>`
        SELECT ${history ? pg`` : pg`DISTINCT ON (link_key)`} body
        FROM ledger_scenario_projection.link_journal
        WHERE run_id = ${run} AND revision <= ${asOf}
        ORDER BY ${history ? pg`revision, ordinal` : pg`link_key, is_human DESC, revision DESC, ordinal DESC`}
      `.pipe(
        Effect.flatMap((rows) =>
          Schema.decodeUnknown(LinkRecords)(rows.map(({ body }) => body))
        )
      ),
  };
};
