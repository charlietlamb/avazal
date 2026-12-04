import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { chainStatement } from "../src/postgres/chain";
import { byId, type RefNeighbors } from "../src/postgres/chain-neighbors";
import type { ChainQuery } from "../src/read";

export const prepareMaterializedChain = (
  sql: PgClient.PgClient,
  orgId: string
) =>
  Effect.gen(function* () {
    yield* sql`
      create temporary table ledger_chain_neighbors on commit drop as
      with links as (
        select r.event_id as origin, e.id as neighbor
        from ledger.refs r
        join ledger.events e on e.org_id = r.org_id and e.id = r.target
        where r.org_id = ${orgId} and r.basis <> 'derived'
        union all
        select r.event_id as origin, e.id as neighbor
        from ledger.refs r
        join ledger.events e on e.org_id = r.org_id and e.subject = r.target collate "default"
        where r.org_id = ${orgId} and r.basis <> 'derived'
      ), neighbors as (
        select origin, neighbor from links
        union
        select neighbor, origin from links
      )
      select ${orgId}::text as org_id, origin, neighbor from neighbors
    `;
    yield* sql`create unique index on pg_temp.ledger_chain_neighbors (org_id, origin, neighbor)`;
    yield* sql`analyze pg_temp.ledger_chain_neighbors`;
  });

const materializedRefNeighbors: RefNeighbors = (scope) => {
  const { sql, orgId, visited, width } = scope;
  return sql`
    select candidate.id
    from origins origin
    cross join lateral (
      select adjacency.neighbor as id
      from pg_temp.ledger_chain_neighbors adjacency
      cross join lateral (${byId(scope, sql`adjacency.neighbor`)} offset 0) visible_match
      where adjacency.org_id = ${orgId}
        and adjacency.origin = origin.id
        and adjacency.neighbor <> all(${visited})
      order by adjacency.neighbor
      limit ${width}
    ) candidate
  `;
};

export const materializedChainStatement = (
  sql: PgClient.PgClient,
  orgId: string,
  query: typeof ChainQuery.Type
) => chainStatement(sql, orgId, query, materializedRefNeighbors);

export const makeMaterializedChain =
  (sql: PgClient.PgClient) => (orgId: string, query: typeof ChainQuery.Type) =>
    materializedChainStatement(sql, orgId, query).pipe(
      Effect.map(([row]) => row)
    );
