import { sql } from "drizzle-orm";
import { MILESTONES } from "../milestones";
import { currentUnerasedEvent } from "../visible";
import { eligibleTargets } from "./eligible-targets";

interface MetricsWindow {
  readonly end: Date;
  readonly start: Date;
}

const ORG_LIMIT = 2000;
const MEMBER_LIMIT = 50_000;
const ORG_MEMBER_LIMIT = 5000;
const EVENT_LIMIT = 5000;
const MILESTONE_ORG_LIMIT = 12;
const MSG = "slack.message.posted";

const bounded = (limit: number) =>
  sql`case when count(*) <= ${limit} then count(*)::int end`;

const milestoneTypes = (prefix: "github." | "slack.") =>
  sql.join(
    MILESTONES.filter((name) => name.startsWith(prefix)).map(
      (name) => sql`${name}`
    ),
    sql`, `
  );

const slackMilestones = milestoneTypes("slack.");
const githubMilestones = milestoneTypes("github.");

const orgMetrics = (window: MetricsWindow, details: boolean) => {
  const start = window.start.toISOString();
  const end = window.end.toISOString();
  return sql`
    with ${eligibleTargets(sql`o.id`)},
    captured as materialized (
      select e.type
      from ledger.events e
      join eligible t on t.scope = e.key_scope and t.source_id = e.source_id
      where e.org_id = o.id and e.occurred_at >= ${start} and e.occurred_at < ${end}
        and ((t.kind = 'slack' and (e.type in (${slackMilestones}) ${details ? sql`or e.type = ${MSG}` : sql``}))
          or (t.kind = 'github_app' and e.type in (${githubMilestones})))
        and ${currentUnerasedEvent}
      limit ${EVENT_LIMIT + 1}
    ),
    counts as (
      select count(*) <= ${EVENT_LIMIT} as complete,
        count(*) filter (where type = ${MSG})::int as messages,
        count(*) filter (where type <> ${MSG})::int as milestones
      from captured
    )
    select case when ready.activity then milestones end as milestones
    ${
      details
        ? sql`,
      (select ${bounded(ORG_MEMBER_LIMIT)} from
        (select 1 from public.member m where m.organization_id = o.id limit ${ORG_MEMBER_LIMIT + 1}) members) as members,
      case when c.sources then (select count(distinct kind)::int from shared_sources) end as providers,
      case when c.sources then (select count(*)::int from shared_sources where active) end as active,
      case when c.sources and c.targets then (select count(*)::int from eligible where kind = 'slack') end as channels,
      case when c.sources and c.targets then (select count(*)::int from eligible where kind = 'github_app') end as repositories,
      case when ready.activity then messages end as messages,
      case when ready.activity then milestones end as "externalEvents",
      null::integer as notifications
    `
        : sql``
    }
    from coverage c cross join counts
    cross join lateral (select c.sources and c.targets and counts.complete as activity) ready
  `;
};

export const overviewQuery = (window: MetricsWindow) => sql`
  with milestone_orgs as materialized (
    select id from public.organization order by id limit ${MILESTONE_ORG_LIMIT + 1}
  )
  select
    (select ${bounded(ORG_LIMIT)} from
      (select 1 from public.organization limit ${ORG_LIMIT + 1}) orgs) as workspaces,
    (select case when count(*) <= ${MEMBER_LIMIT} then count(distinct user_id)::int end
      from (select user_id from public.member limit ${MEMBER_LIMIT + 1}) members) as users,
    case when (select count(*) from milestone_orgs) <= ${MILESTONE_ORG_LIMIT}
      then (select case when count(*) = count(m.milestones) then coalesce(sum(m.milestones), 0)::int end
        from milestone_orgs o cross join lateral (${orgMetrics(window, false)}) m)
    end as milestones
`;

export const workspacesQuery = (
  window: MetricsWindow,
  pageSize: number,
  after: string | undefined
) => sql`
  select o.id, m.members, m.providers, m.active, m.channels, m.repositories, m.messages, m."externalEvents", m.notifications
  from (select id from public.organization
    ${after === undefined ? sql`` : sql`where id > ${after}`}
    order by id limit ${pageSize + 1}) o
  cross join lateral (${orgMetrics(window, true)}) m
  order by o.id
`;
