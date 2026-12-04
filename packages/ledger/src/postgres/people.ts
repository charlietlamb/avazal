import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { PeopleQuery, PeopleResult } from "../read";

export const makePeople =
  (sql: PgClient.PgClient) =>
  (org: string, { query }: typeof PeopleQuery.Type) =>
    sql<(typeof PeopleResult.Type)["items"][number]>`
      SELECT p.id, p.name, CASE WHEN p.id = ${query} OR i.person_id IS NOT NULL
        THEN 'exact' ELSE 'candidates' END AS match
      FROM ledger.people p
      LEFT JOIN ledger.identities i ON i.org_id = p.org_id AND i.person_id = p.id AND i.actor = ${query}
      WHERE p.org_id = ${org}
      AND (p.id = ${query} OR i.person_id IS NOT NULL OR strpos(lower(p.name), lower(${query})) > 0)
      ORDER BY match DESC, p.name, p.id LIMIT 5
    `.pipe(Effect.map((items) => ({ items, nextCursor: null })));
