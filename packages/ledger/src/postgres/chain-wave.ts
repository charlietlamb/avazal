import type { PgClient } from "@effect/sql-pg";
import {
  byId,
  bySubject,
  type ChainFragment,
  type NeighborScope,
  type RefNeighbors,
} from "./chain-neighbors";
import { visible } from "./visible";

export const chainBounds = (depth = 6, limit = 500) => ({
  depth: Math.min(
    6,
    Math.max(0, Number.isFinite(depth) ? Math.trunc(depth) : 6)
  ),
  limit: Math.min(
    500,
    Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 500)
  ),
});

export interface ChainWave {
  readonly ids: readonly string[];
}

export const seedWave = (
  sql: PgClient.PgClient,
  orgId: string,
  ref: string,
  limit: number
) => {
  const scope: NeighborScope = {
    sql,
    orgId,
    visited: sql`array[]::text[]`,
    width: sql`${limit + 1}::integer`,
  };
  return sql<ChainWave>`
    select array(
      ${byId(scope, sql`${ref}`)}
      union
      (${bySubject(scope, sql`${ref}`)})
      order by id
      limit ${scope.width}
    ) as ids
    offset 0
  `;
};

export const nextWave = (
  scope: NeighborScope,
  frontier: ChainFragment,
  refNeighbors: RefNeighbors
) => {
  const { sql, orgId, width } = scope;
  return sql<ChainWave>`
    select array(
      with origins as materialized (
        select e.id, e.subject
        from unnest(${frontier}) frontier(id)
        join ledger.events e on e.id = frontier.id
        where ${visible(sql, orgId)}
      )
      select distinct candidate.id
      from (
        select sibling.id
        from (select distinct subject from origins) same_subject
        cross join lateral (${bySubject(scope, sql`same_subject.subject`)}) sibling
        union all
        select neighbor.id
        from origins origin
        cross join lateral (
          select distinct refs.id
          from (${refNeighbors(scope)}) refs
          order by refs.id
          limit ${width}
        ) neighbor
      ) candidate
      order by candidate.id
      limit ${width}
    ) as ids
    offset 0
  `;
};
