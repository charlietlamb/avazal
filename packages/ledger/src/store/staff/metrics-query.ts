import { type SQL, sql } from "drizzle-orm";
import { MILESTONES } from "../milestones";
import { currentUnerasedEvent } from "../visible";
import { eligibleTargets } from "./eligible-targets";

interface MetricsWindow {
  readonly end: SQL;
  readonly start: SQL;
}

export const STAFF_WORKSPACE_LIMIT = 2000;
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

const inboxActivity = ({ start, end }: MetricsWindow) => sql`
  with done_marks as materialized (
    select m.ask_id, max(m.done_seq) as done_seq
    from ledger.inbox_marks m
    where m.org_id = o.id and m.done_seq is not null and m.dismissed is null
      and m.updated_at >= ${start} and m.updated_at < ${end}
    group by m.ask_id
  )
  select
    case when count(*) <= ${EVENT_LIMIT} then count(*) filter (where created)::int end as created,
    case when count(*) <= ${EVENT_LIMIT} then count(*) filter (where marked_done)::int end as marked_done
  from (
    select first_event.occurred_at >= ${start} as created, mark.done_seq >= e.seq as marked_done
    from ledger.asks a
    join ledger.events e on e.org_id = a.org_id and e.id = a.last_event_id
    join eligible t on t.source_id = e.source_id and t.scope = e.key_scope
    join lateral (
      select e.occurred_at from ledger.events e
      where e.org_id = a.org_id and e.id = a.first_event_id
        and e.source_id = t.source_id and e.key_scope = t.scope and ${currentUnerasedEvent}
    ) first_event on true
    left join done_marks mark on mark.ask_id = a.id
    where a.org_id = o.id and a.until_seq is null and first_event.occurred_at < ${end}
      and (first_event.occurred_at >= ${start} or mark.done_seq >= e.seq)
      and ${currentUnerasedEvent}
    limit ${EVENT_LIMIT + 1}
  ) activity
`;

const notificationCount = ({ start, end }: MetricsWindow) => sql`
  select case when count(*) = count(shared) then ${bounded(EVENT_LIMIT)} end
  from (
    select logged.shared
    from ledger.fires f
    join ledger.events e on e.org_id = f.org_id and e.id = f.event_id
    join eligible t on t.source_id = e.source_id and t.scope = e.key_scope
    cross join lateral (
      select bool_and(exists (
        select 1 from eligible destination
        where destination.kind = 'slack' and destination.source_id = b.source_id
          and destination.scope = 'ledger:' || b.org_id || ':' || b.source_id || ':' || b.channel
      )) as shared,
        bool_or(b.sent_at >= ${start} and b.sent_at < ${end}) as in_window
      from ledger.bot_messages b
      where b.org_id = f.org_id and b.channel = f.destination and b.ts = f.delivery->>'ts'
        and b.reason = 'trigger' and b.refs[2] = f.id and b.person_id is null
    ) logged
    where f.org_id = o.id and f.state = 'done' and f.outcome = 'sent'
      and f.settled_at >= ${start}
      and starts_with(f.destination, 'C') and f.delivery->>'channel' = f.destination
      and nullif(f.delivery->>'ts', '') is not null and ${currentUnerasedEvent}
      and (logged.shared is null or (logged.shared and logged.in_window))
    limit ${EVENT_LIMIT + 1}
  ) sends
`;

const orgMetrics = (window: MetricsWindow, details: boolean) => {
  const { start, end } = window;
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
      case when c.sources and c.targets and c.slack then (select count(*)::int from eligible where kind = 'slack') end as channels,
      case when c.sources and c.targets then (select count(*)::int from eligible where kind = 'github_app') end as repositories,
      case when ready.activity then messages end as messages,
      case when ready.activity then milestones end as "externalEvents",
      inbox.created as "inboxCreated",
      inbox.marked_done as "inboxMarkedDone",
      case when ready.coverage then (${notificationCount(window)}) end as notifications
    `
        : sql``
    }
    from coverage c cross join counts
    cross join lateral (
      select c.sources and c.targets and c.slack as coverage,
        c.sources and c.targets and c.slack and counts.complete as activity
    ) ready
    ${
      details
        ? sql`left join lateral (${inboxActivity(window)}) inbox on ready.coverage`
        : sql``
    }
  `;
};

export const overviewQuery = (window: MetricsWindow) => sql`
  with milestone_orgs as materialized (
    select id from public.organization order by id limit ${MILESTONE_ORG_LIMIT + 1}
  )
  select
    (select ${bounded(STAFF_WORKSPACE_LIMIT)} from
      (select 1 from public.organization limit ${STAFF_WORKSPACE_LIMIT + 1}) orgs) as workspaces,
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
  offset: SQL,
  labelKey: SQL
) => sql`
  select left(encode(sha256(convert_to(o.id, 'UTF8') || ${labelKey}), 'hex'), 16) as id,
    to_jsonb(m) - 'milestones' as metrics, o.id as sort_key
  from (select id from public.organization
    where ${offset} between 0 and ${STAFF_WORKSPACE_LIMIT - 1}
    order by id limit greatest(0, least(${pageSize + 1}, ${STAFF_WORKSPACE_LIMIT} - greatest(${offset}, 0)))
    offset least(greatest(${offset}, 0), ${STAFF_WORKSPACE_LIMIT})) o
  cross join lateral (${orgMetrics(window, true)}) m
  order by o.id
`;
