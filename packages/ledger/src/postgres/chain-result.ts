import type { PgClient } from "@effect/sql-pg";
import type { ChainQuery, ChainResult } from "../read";
import type { ChainFragment } from "./chain-neighbors";
import { selectEvent } from "./event-row";
import { visible } from "./visible";

const EDGE_LIMIT = 5000;

const detailedEvent = (sql: PgClient.PgClient) => sql`
  picked.event || jsonb_build_object('refs', coalesce((
    select jsonb_agg(original.ref order by original.position)
    from jsonb_array_elements(picked.event -> 'refs') with ordinality original(ref, position)
    where exists (
      select 1 from targets where targets.target = original.ref ->> 'to'
    )
  ), '[]'::jsonb))
`;

export const chainResult = (
  sql: PgClient.PgClient,
  orgId: string,
  format: (typeof ChainQuery.Type)["format"],
  ids: ChainFragment,
  truncated: ChainFragment
) => {
  const event = format === "detailed" ? detailedEvent(sql) : sql`picked.event`;
  return sql<typeof ChainResult.Type>`
    with picked as materialized (
      select e.id, e.subject, e.occurred_at, ${selectEvent(sql, format)}
      from unnest(${ids}) picked_ids(id)
      join ledger.events e on e.id = picked_ids.id
      where ${visible(sql, orgId)}
    ), targets as materialized (
      select id, id as target from picked
      union all
      select id, subject as target from picked where subject <> id
    ), edges as materialized (
      select source.id as "from", edge."to", edge.rel, edge.basis
      from (select id from picked order by id) source
      cross join lateral (
        select distinct targets.id as "to", r.rel, r.basis
        from ledger.refs r join targets on targets.target = r.target
        where r.org_id = ${orgId} and r.event_id = source.id
        order by targets.id, r.rel, r.basis
        limit ${EDGE_LIMIT + 1}
      ) edge
      limit ${EDGE_LIMIT + 1}
    )
    select jsonb_agg(${event} order by picked.occurred_at, picked.id) as items,
      coalesce(
        (select jsonb_agg(edge order by edge."from", edge."to", edge.rel, edge.basis)
         from (select * from edges limit ${EDGE_LIMIT}) edge),
        '[]'::jsonb
      ) as refs,
      ${truncated} or (select count(*) > ${EDGE_LIMIT} from edges) as truncated
    from picked
    having count(*) > 0
  `;
};
