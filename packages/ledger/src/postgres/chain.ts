import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { ChainQuery, ChainResult } from "../read";
import { liveRefNeighbors, type RefNeighbors } from "./chain-neighbors";
import { chainResult } from "./chain-result";
import { chainBounds, nextWave, seedWave } from "./chain-wave";

export const chainStatement = (
  sql: PgClient.PgClient,
  orgId: string,
  query: typeof ChainQuery.Type,
  refNeighbors: RefNeighbors = liveRefNeighbors
) => {
  const { depth, limit } = chainBounds(query.depth, query.limit);
  const next = nextWave(
    { sql, orgId, visited: sql`walk.ids`, width: sql`capacity.size + 1` },
    sql`walk.frontier`,
    refNeighbors
  );
  const result = chainResult(
    sql,
    orgId,
    query.format,
    sql`final.ids`,
    sql`final.truncated`
  );
  return sql<typeof ChainResult.Type>`
    with recursive walk(level, ids, frontier, truncated) as (
      select 0, seed.ids[1:${limit}], seed.ids[1:${limit}],
        cardinality(seed.ids) > ${limit}
      from (${seedWave(sql, orgId, query.ref, limit)}) seed
      union all
      select walk.level + 1, walk.ids || next.ids[1:capacity.size],
        next.ids[1:capacity.size], cardinality(next.ids) > capacity.size
      from walk
      cross join lateral (
        select case when walk.level < ${depth} then ${limit} - cardinality(walk.ids)
          else 0 end as size
      ) capacity
      cross join lateral (${next}) next
      where not walk.truncated and cardinality(walk.frontier) > 0
    )
    select result.*
    from (select ids, truncated from walk order by level desc limit 1) final
    cross join lateral (${result}) result
  `;
};

export const makeChain =
  (sql: PgClient.PgClient) => (orgId: string, query: typeof ChainQuery.Type) =>
    chainStatement(sql, orgId, query).pipe(Effect.map(([row]) => row));
