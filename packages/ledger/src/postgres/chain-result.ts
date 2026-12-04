import type { PgClient } from "@effect/sql-pg";
import type { ChainQuery, ChainResult } from "../read";
import type { ChainFragment } from "./chain-neighbors";
import { selectEvent } from "./event-row";
import { visible } from "./visible";

export const chainResult = (
  sql: PgClient.PgClient,
  orgId: string,
  format: (typeof ChainQuery.Type)["format"],
  ids: ChainFragment,
  truncated: ChainFragment
) => sql<typeof ChainResult.Type>`
  with picked as materialized (
    select e.id, e.subject, e.occurred_at, ${selectEvent(sql, format)}
    from unnest(${ids}) picked_ids(id)
    join ledger.events e on e.id = picked_ids.id
    where ${visible(sql, orgId)}
  ), edges as (
    select source.id as "from", destination.id as "to", r.rel, r.basis
    from picked source
    join ledger.refs r on r.org_id = ${orgId} and r.event_id = source.id
    join (
      select id, id as target from picked
      union all
      select id, subject as target from picked where subject <> id
    ) destination on destination.target = r.target
  )
  select jsonb_agg(event order by occurred_at, id) as items,
    coalesce(
      (select jsonb_agg(edge order by edge."from", edge."to", edge.rel, edge.basis)
       from (select distinct * from edges) edge),
      '[]'::jsonb
    ) as refs,
    ${truncated} as truncated
  from picked
  having count(*) > 0
`;
