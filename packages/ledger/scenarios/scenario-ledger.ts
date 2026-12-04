import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { addPeople } from "../bench/spike-data";

export const setupScenarioLedger = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  yield* sql`CREATE SCHEMA IF NOT EXISTS ledger_scenario`;
  yield* sql`
    CREATE TABLE IF NOT EXISTS ledger_scenario.fires (
      run_id text NOT NULL,
      scenario_id text NOT NULL,
      mode text NOT NULL,
      trigger_id text NOT NULL,
      event_id text NOT NULL,
      PRIMARY KEY (run_id, scenario_id, mode, trigger_id, event_id)
    )
  `;
});

export const seedPeople = addPeople;

export const assignPerson = (orgId: string, actor: string, person: string) =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    yield* sql`
      INSERT INTO ledger.identities (org_id, actor, person_id)
      VALUES (${orgId}, ${actor}, ${person})
      ON CONFLICT (org_id, actor) DO UPDATE SET person_id = excluded.person_id
    `;
  }).pipe(Effect.withSpan("ScenarioLedger.assignPerson"));

export const recordFire = (
  scope: { run: string; scenario: string; mode: string },
  trigger: string,
  event: string
) =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    const inserted = yield* sql`
      INSERT INTO ledger_scenario.fires
        (run_id, scenario_id, mode, trigger_id, event_id)
      VALUES (${scope.run}, ${scope.scenario}, ${scope.mode}, ${trigger}, ${event})
      ON CONFLICT DO NOTHING RETURNING event_id
    `;
    return inserted.length > 0;
  }).pipe(Effect.withSpan("ScenarioLedger.recordFire"));

export const fixtureCounts = (orgId: string) =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    const [counts] = yield* sql<{ total: number; seed: number; org: number }>`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE source_id ~ '^src_[0-9a-z]{26}$')::int AS seed,
        count(*) FILTER (WHERE org_id = ${orgId})::int AS org
      FROM ledger.events
    `;
    return counts ?? { total: 0, seed: 0, org: 0 };
  });
