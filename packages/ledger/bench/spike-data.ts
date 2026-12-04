import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";

export const setupSpike = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  const ddl = yield* Effect.promise(() =>
    Bun.file(new URL("../src/postgres/schema.sql", import.meta.url)).text()
  );
  yield* sql.withTransaction(sql.unsafe(ddl));
  yield* sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`;
});

export const addPeople = (
  people: readonly {
    orgId: string;
    personId: string;
    displayName: string;
    actorKeys: readonly string[];
  }[]
) =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    yield* sql`
    WITH people AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(people)}::jsonb)
      AS p("orgId" text, "personId" text, "displayName" text, "actorKeys" jsonb)
    ), inserted AS (
      INSERT INTO ledger.people (org_id, id, name)
      SELECT "orgId", "personId", "displayName" FROM people ON CONFLICT DO NOTHING
    )
    INSERT INTO ledger.identities (org_id, actor, person_id)
    SELECT "orgId", key, "personId" FROM people CROSS JOIN LATERAL jsonb_array_elements_text("actorKeys") key
    ON CONFLICT DO NOTHING
  `;
  });
