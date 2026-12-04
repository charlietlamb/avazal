import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { ChainQuery } from "../read";
import { chainStatement } from "./chain";
import type { RefNeighbors } from "./chain-neighbors";
import { visible } from "./visible";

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
        where r.org_id = ${orgId}
        union all
        select r.event_id as origin, e.id as neighbor
        from ledger.refs r
        join ledger.events e on e.org_id = r.org_id and e.subject = r.target collate "default"
        where r.org_id = ${orgId}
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

const materializedRefNeighbors: RefNeighbors = ({
  sql,
  orgId,
  visited,
  width,
}) =>
  sql`
    select adjacency.neighbor as id
    from pg_temp.ledger_chain_neighbors adjacency
    where adjacency.org_id = ${orgId}
      and adjacency.origin = origin.id
      and adjacency.neighbor <> all(${visited})
      and exists (
        select 1 from ledger.events e
        where e.id = adjacency.neighbor and ${visible(sql, orgId)}
      )
    order by adjacency.neighbor
    limit ${width}
  `;

export const materializedChainStatement = (
  sql: PgClient.PgClient,
  orgId: string,
  query: typeof ChainQuery.Type
) =>
  chainStatement(
    sql,
    orgId,
    query,
    (scope) => sql`(${materializedRefNeighbors(scope)})`
  );

export const makeMaterializedChain =
  (sql: PgClient.PgClient) => (orgId: string, query: typeof ChainQuery.Type) =>
    materializedChainStatement(sql, orgId, query).pipe(
      Effect.map(([row]) => row)
    );
