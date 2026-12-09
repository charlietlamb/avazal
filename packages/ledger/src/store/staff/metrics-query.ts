import { type SQL, sql } from "drizzle-orm";
import { MILESTONES } from "../milestones";
import { currentUnerasedEvent } from "../visible";
import { eligibleTargets } from "./eligible-targets";

interface MetricsWindow {
  readonly end: SQL;
  readonly start: SQL;
}

const ORGANIZATION_LIMIT = 500;
const MEMBER_LIMIT = 5000;
const EVENT_LIMIT = 5000;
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
  select ${bounded(EVENT_LIMIT)} as created,
    case when count(*) <= ${EVENT_LIMIT} then count(*) filter (where marked_done)::int end as marked_done
  from (
    select exists (
      select 1 from ledger.inbox_marks m
      where m.org_id = a.org_id and m.ask_id = a.id
        and m.done_seq >= e.seq and m.dismissed is null
    ) as marked_done
    from ledger.asks a
    join ledger.events e on e.org_id = a.org_id and e.id = a.last_event_id
    join eligible t on t.source_id = e.source_id and t.scope = e.key_scope
    join lateral (
      select e.occurred_at from ledger.events e
      where e.org_id = a.org_id and e.id = a.first_event_id
        and e.source_id = t.source_id and e.key_scope = t.scope and ${currentUnerasedEvent}
    ) first_event on true
    where a.org_id = o.id and a.until_seq is null
      and first_event.occurred_at >= ${start} and first_event.occurred_at < ${end}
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
      and ((logged.shared is null and f.created_at < ${end}) or (logged.shared and logged.in_window))
    limit ${EVENT_LIMIT + 1}
  ) sends
`;

const orgMetrics = (window: MetricsWindow) => {
  const { start, end } = window;
  return sql`
    with ${eligibleTargets(sql`o.id`)},
    captured as materialized (
      select e.type
      from ledger.events e
      join eligible t on t.scope = e.key_scope and t.source_id = e.source_id
      where e.org_id = o.id and e.occurred_at >= ${start} and e.occurred_at < ${end}
        and ((t.kind = 'slack' and e.type in (${slackMilestones}, ${MSG}))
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
    select
      (select ${bounded(MEMBER_LIMIT)} from
        (select 1 from public.member m where m.organization_id = o.id limit ${MEMBER_LIMIT + 1}) members) as members,
      case when c.sources then (select count(distinct kind)::int from shared_sources) end as providers,
      case when c.sources then (select count(*)::int from shared_sources where active) end as active,
      case when c.sources and c.targets and c.slack then (select count(*)::int from eligible where kind = 'slack') end as channels,
      case when c.sources and c.targets then (select count(*)::int from eligible where kind = 'github_app') end as repositories,
      case when ready.activity then messages end as messages,
      case when ready.activity then milestones end as milestones,
      inbox.created as "inboxCreated",
      inbox.marked_done as "inboxMarkedDone",
      case when ready.coverage then (${notificationCount(window)}) end as notifications
    from coverage c cross join counts
    cross join lateral (
      select c.sources and c.targets and c.slack as coverage,
        c.sources and c.targets and c.slack and counts.complete as activity
    ) ready
    left join lateral (${inboxActivity(window)}) inbox on ready.coverage
  `;
};

export const organizationsQuery = (window: {
  readonly end: Date;
  readonly start: Date;
}) => sql`
  select o.id, o.name, m.*
  from (select id, name from public.organization order by id limit ${ORGANIZATION_LIMIT}) o
  cross join lateral (${orgMetrics({
    start: sql`${window.start.toISOString()}::timestamptz`,
    end: sql`${window.end.toISOString()}::timestamptz`,
  })}) m
  order by coalesce(m.messages, 0) + coalesce(m.milestones, 0) + coalesce(m."inboxCreated", 0) desc,
    m.members desc nulls last, o.name
`;
