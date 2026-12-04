import type { PgClient } from "@effect/sql-pg";
import type { ChainQuery, ChainResult } from "../read";
import type { ChainFragment } from "./chain-neighbors";
import { selectEvent } from "./event-row";
import { visible } from "./visible";

const EDGE_LIMIT = 5000;

const detailRefs = (sql: PgClient.PgClient) => sql`
  left join (
    select "from", jsonb_agg(jsonb_build_object('to', target, 'rel', rel) order by target, rel) as refs
    from (
      select distinct edge."from", original.target, edge.rel
      from kept_edges edge
      cross join unnest(edge.original_targets) original(target)
    ) originals
    group by "from"
  ) detail on detail."from" = picked.id
`;

export const chainResult = (
  sql: PgClient.PgClient,
  orgId: string,
  format: (typeof ChainQuery.Type)["format"],
  ids: ChainFragment,
  truncated: ChainFragment
) => {
  const detailed = format === "detailed";
  const event = detailed
    ? sql`picked.event || jsonb_build_object('refs', coalesce(detail.refs, '[]'::jsonb))`
    : sql`picked.event`;
  const originalTargets = detailed
    ? sql`, array_agg(distinct r.target) as original_targets`
    : sql``;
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
    ), candidate_refs as materialized (
      select r.*
      from picked source
      cross join lateral (
        select event_id, target, rel, basis
        from ledger.refs
        where org_id = ${orgId} and event_id = source.id
        offset 0
      ) r
    ), edges as materialized (
      select r.event_id as "from", targets.id as "to", r.rel, r.basis ${originalTargets}
      from candidate_refs r
      join targets on targets.target = r.target and targets.id <> r.event_id
      group by r.event_id, targets.id, r.rel, r.basis
      order by r.event_id, targets.id, r.rel, r.basis
      limit ${EDGE_LIMIT + 1}
    ), kept_edges as materialized (
      select * from edges order by "from", "to", rel, basis limit ${EDGE_LIMIT}
    )
    select jsonb_agg(${event} order by picked.occurred_at, picked.id) as items,
      coalesce((
        select jsonb_agg(jsonb_build_object('from', "from", 'to', "to", 'rel', rel, 'basis', basis)
          order by "from", "to", rel, basis)
        from kept_edges
      ), '[]'::jsonb) as refs,
      ${truncated} or (select count(*) > ${EDGE_LIMIT} from edges) as truncated
    from picked ${detailed ? detailRefs(sql) : sql``}
    having count(*) > 0
  `;
};
