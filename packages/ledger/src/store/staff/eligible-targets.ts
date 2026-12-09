import { type SQL, sql } from "drizzle-orm";

const SOURCE_LIMIT = 100;
const TARGET_LIMIT = 500;

const bySource = sql`i.org_id = s.org_id and i.source_id = s.id`;
const unrestricted = sql`not exists (
  select 1 from ledger.restricted_scopes r
  where r.org_id = c.org_id and r.key_scope = c.scope
)`;

export const eligibleTargets = (org: SQL) => sql`
  sources as materialized (
    select s.org_id, s.id, s.kind
    from ledger.sources s
    where s.org_id = ${org} and s.enabled and s.private_to is null
      and s.kind in ('slack', 'github_app')
    order by s.id limit ${SOURCE_LIMIT + 1}
  ),
  shared_sources as materialized (
    select s.*,
      case s.kind
        when 'slack' then exists (
          select 1 from ledger.slack_installs i where ${bySource} and i.disabled_at is null
        )
        when 'github_app' then exists (
          select 1 from ledger.github_installs i where ${bySource} and i.state = 'active'
        )
      end as active
    from sources s
  ),
  targets as materialized (
    select s.org_id, s.id as source_id, s.kind, t.target,
      'ledger:' || s.org_id || ':' || s.id || ':' || t.target as scope
    from shared_sources s
    cross join lateral (
      select target from ledger.source_targets t
      where t.org_id = s.org_id and t.source_id = s.id and t.state = 'recording'
      order by t.target limit ${TARGET_LIMIT + 1}
    ) t
    where s.active
    limit ${TARGET_LIMIT + 1}
  ),
  classified as materialized (
    select c.source_id, c.kind, c.scope, coalesce(sc.name, c.target) as place,
      case c.kind
        when 'github_app' then true
        when 'slack' then case when sc.channel_id is not null
          then not sc.restricted and sc.pause_reason is null end
      end as eligible
    from targets c
    left join ledger.slack_channels sc
      on c.kind = 'slack' and sc.org_id = c.org_id and sc.source_id = c.source_id
      and sc.channel_id = c.target
    where ${unrestricted} and (c.kind = 'github_app' or starts_with(c.target, 'C'))
  ),
  eligible as materialized (
    select source_id, kind, scope, place from classified where eligible
  ),
  coverage as (
    select (select count(*) from sources) <= ${SOURCE_LIMIT} as sources,
      (select count(*) from targets) <= ${TARGET_LIMIT} as targets,
      not exists (select 1 from classified where eligible is null) as slack
  )
`;
