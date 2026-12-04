import type { PgClient } from "@effect/sql-pg";
import { visible } from "./visible";

type Sql = PgClient.PgClient;
export type ChainFragment = ReturnType<Sql["literal"]>;

export interface NeighborScope {
  readonly orgId: string;
  readonly sql: Sql;
  readonly visited: ChainFragment;
  readonly width: ChainFragment;
}

export type RefNeighbors = (scope: NeighborScope) => ChainFragment;

const unseen = ({ sql, orgId, visited }: NeighborScope) =>
  sql`${visible(sql, orgId)} and e.id <> all(${visited})`;

export const bySubject = (scope: NeighborScope, subject: ChainFragment) => {
  const { sql, width } = scope;
  return sql`
    select matching.id
    from (
      select e.id
      from ledger.events e
      where e.subject = ${subject} collate "default" and ${unseen(scope)}
      offset 0
    ) matching
    order by matching.id
    limit ${width}
  `;
};

export const byId = (scope: NeighborScope, id: ChainFragment) => {
  const { sql } = scope;
  return sql`
    select e.id
    from ledger.events e
    where e.id = ${id} and ${unseen(scope)}
  `;
};

const refNeighbors =
  (trustedOnly: boolean): RefNeighbors =>
  (scope) => {
    const { sql, orgId, width, visited } = scope;
    const basis = trustedOnly ? sql`and r.basis <> 'derived'` : sql``;
    return sql`
    select candidate.id
    from (
      select distinct r.target
      from origins origin
      cross join lateral (
        select r.target
        from ledger.refs r
        where r.org_id = ${orgId} and r.event_id = origin.id ${basis}
        offset 0
      ) r
    ) outbound
    cross join lateral (
      ${byId(scope, sql`outbound.target`)}
      union
      (${bySubject(scope, sql`outbound.target`)})
    ) candidate
    union all
    select candidate.id
    from (
      select id as target from origins
      union
      select subject as target from origins
    ) inbound
    cross join lateral (
      select matched.id
      from (
        select distinct r.event_id as id
        from ledger.refs r
        where r.org_id = ${orgId}
          and r.target = inbound.target ${basis}
          and r.event_id <> all(${visited})
        order by r.event_id
      ) matched
      cross join lateral (${byId(scope, sql`matched.id`)} offset 0) visible_match
      order by matched.id
      limit ${width}
    ) candidate
  `;
  };

export const liveRefNeighbors = refNeighbors(true);
export const allRefNeighbors = refNeighbors(false);
