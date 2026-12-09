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
const PLACE_LIMIT = 5;
const MSG = "slack.message.posted";
const ACCOUNTS = ["slack", "github", "linear", "email"] as const;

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

const actorsOf = (member: SQL) =>
  sql`select a.actor from actors a where a.member_id = ${member}`;

const doneBy = (person: SQL) => sql`exists (
  select 1 from ledger.inbox_marks m
  where m.org_id = o.id and m.ask_id = k.id and m.done_seq >= k.seq
    and m.dismissed is null and ${person}
)`;

const daily = ({ start, end }: MetricsWindow, captured: SQL) => sql`(
  select json_agg(json_build_object('slack', slack, 'github', github) order by day)
  from (
    select d.day,
      count(c.kind) filter (where c.kind = 'slack')::int as slack,
      count(c.kind) filter (where c.kind = 'github_app')::int as github
    from generate_series(${start}, ${end} - interval '1 day', interval '1 day') d(day)
    left join (${captured}) c on c.occurred_at >= d.day and c.occurred_at < d.day + interval '1 day'
    group by d.day
  ) days
)`;

const busiestPlaces = sql`(
  select coalesce(json_agg(json_build_object('kind', kind, 'name', place, 'events', events)
    order by events desc, place), '[]'::json)
  from (
    select kind, place, count(*)::int as events from captured
    group by kind, place order by events desc, place limit ${PLACE_LIMIT}
  ) places
)`;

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

const directMessages = ({ start, end }: MetricsWindow) => sql`(
  select ${bounded(EVENT_LIMIT)} from (
    select 1 from ledger.bot_messages b
    where b.org_id = o.id and b.person_id = p.person
      and b.sent_at >= ${start} and b.sent_at < ${end}
    limit ${EVENT_LIMIT + 1}
  ) sent
)`;

const peopleRows = (window: MetricsWindow) => {
  const mine = sql`select * from captured where actor in (${actorsOf(sql`p.id`)})`;
  return sql`(
    select coalesce(json_agg(json_build_object(
      'id', p.id, 'name', p.name, 'email', p.email, 'image', p.image, 'role', p.role,
      'joinedAt', p.created_at at time zone 'UTC',
      'accounts', array(
        select distinct split_part(a.actor, ':', 1) from actors a
        where a.member_id = p.id
          and split_part(a.actor, ':', 1) in (${sql.join(
            ACCOUNTS.map((account) => sql`${account}`),
            sql`, `
          )})
        order by 1
      ),
      'events', case when ready.activity then activity.events end,
      'activeDays', case when ready.activity then activity.active_days end,
      'lastActiveAt', case when ready.activity then activity.last_active end,
      'days', case when ready.activity then ${daily(window, mine)} end,
      'inboxCreated', case when ready.inbox then inbox.created end,
      'inboxMarkedDone', case when ready.inbox then inbox.done end,
      'notifications', ${directMessages(window)}
    ) order by activity.events desc, p.name, p.id), '[]'::json)
    from (select * from people limit ${MEMBER_LIMIT}) p
    cross join lateral (
      select count(*)::int as events,
        count(distinct (c.occurred_at at time zone 'UTC')::date)::int as active_days,
        max(c.occurred_at) as last_active
      from (${mine}) c
    ) activity
    cross join lateral (
      select count(*)::int as created,
        count(*) filter (where ${doneBy(sql`m.person_id = p.person`)})::int as done
      from asked k where k.addressee in (${actorsOf(sql`p.id`)})
    ) inbox
  )`;
};

const orgMetrics = (window: MetricsWindow) => {
  const { start, end } = window;
  return sql`
    with ${eligibleTargets(sql`o.id`)},
    captured as materialized (
      select e.type, e.occurred_at, e.actor, t.kind, t.place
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
        count(*) filter (where type <> ${MSG})::int as milestones,
        max(occurred_at) as last_active
      from captured
    ),
    asked as materialized (
      select a.id, a.addressee, e.seq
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
    ),
    people as materialized (
      select m.id, m.role, m.created_at, u.name, u.email, u.image,
        'per_' || encode(convert_to(m.user_id, 'UTF8'), 'hex') as person
      from public.member m
      join public."user" u on u.id = m.user_id
      where m.organization_id = o.id
      order by m.created_at, m.id
      limit ${MEMBER_LIMIT + 1}
    ),
    actors as materialized (
      select p.id as member_id, i.actor
      from people p
      join ledger.identities i on i.org_id = o.id and i.person_id = p.person
      where i.applied and i.until_seq is null
    )
    select
      (select ${bounded(MEMBER_LIMIT)} from people) as members,
      case when c.sources then array(
        select distinct kind from shared_sources where active order by kind
      ) end as sources,
      case when ready.coverage then (select count(*)::int from eligible where kind = 'slack') end as channels,
      case when c.sources and c.targets then (select count(*)::int from eligible where kind = 'github_app') end as repositories,
      case when ready.activity then counts.messages end as messages,
      case when ready.activity then counts.milestones end as milestones,
      case when ready.activity then to_json(counts.last_active) end as "lastActiveAt",
      case when ready.activity then ${daily(window, sql`select * from captured`)} end as days,
      case when ready.activity then ${busiestPlaces} end as places,
      case when ready.inbox then (select count(*)::int from asked) end as "inboxCreated",
      case when ready.inbox then (select count(*) filter (where ${doneBy(sql`true`)})::int from asked k) end as "inboxMarkedDone",
      case when ready.coverage then (${notificationCount(window)}) end as notifications,
      ${peopleRows(window)} as people
    from coverage c cross join counts
    cross join lateral (
      select c.sources and c.targets and c.slack as coverage,
        c.sources and c.targets and c.slack and counts.complete as activity,
        c.sources and c.targets and c.slack
          and (select count(*) <= ${EVENT_LIMIT} from asked) as inbox
    ) ready
  `;
};

export const organizationsQuery = (window: {
  readonly end: Date;
  readonly start: Date;
}) => sql`
  select o.id, o.name, o.logo, to_json(o.created_at at time zone 'UTC') as "createdAt", m.*
  from (
    select id, name, logo, created_at from public.organization order by id limit ${ORGANIZATION_LIMIT}
  ) o
  cross join lateral (${orgMetrics({
    start: sql`${window.start.toISOString()}::timestamptz`,
    end: sql`${window.end.toISOString()}::timestamptz`,
  })}) m
  order by coalesce(m.messages, 0) + coalesce(m.milestones, 0) + coalesce(m."inboxCreated", 0) desc,
    m.members desc nulls last, o.name
`;
