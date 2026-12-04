import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";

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
