import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import {
  bareEventColumns,
  EventRow,
  eventColumns,
} from "../../../store/event-columns";
import type { LedgerReader } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select } from "../../../store/store-call";
import { effectiveEdge, visible, wholeOrg } from "../../../store/visible";

const LATEST = Number.MAX_SAFE_INTEGER;

const Member = Schema.Struct({ subject: Schema.String });
const Scope = Schema.Struct({ scope: Schema.String });
const Id = Schema.Struct({ id: Schema.String });

export const threadMembers = (
  db: LedgerReader,
  orgId: string,
  root: string,
  cap: number
) =>
  select(
    db,
    Member,
    sql`with recursive members(subject) as (
      select ${root}::text
      union
      select coalesce(c.subject, g.from_ref)
      from members m
      join ledger.edges g on g.org_id = ${orgId} and g.rel = 'replies_to' and g.until_seq is null
        and ${effectiveEdge("g", LATEST)}
        and (g.to_ref = m.subject or g.to_ref in (
          select p.id from ledger.events p where p.org_id = ${orgId} and p.subject = m.subject))
      left join ledger.events c on c.org_id = ${orgId} and c.id = g.from_ref
    )
    select subject from members limit ${cap}`
  );

export const threadEvents = (
  db: LedgerReader,
  orgId: string,
  subjects: readonly string[],
  cap: number
) =>
  select(
    db,
    EventRow,
    sql`select ${eventColumns(wholeOrg(orgId), LATEST)} from ledger.events e
      where e.subject = any(${textArray(subjects)}) and ${visible(wholeOrg(orgId), LATEST)}
      order by e.occurred_at, e.id limit ${cap}`
  );

export const subjectEventIds = (
  db: LedgerReader,
  orgId: string,
  subjects: readonly string[]
) =>
  select(
    db,
    Id,
    sql`select e.id from ledger.events e
      where e.org_id = ${orgId} and e.subject = any(${textArray(subjects)})`
  );

export const nearbyEvents = (
  db: LedgerReader,
  orgId: string,
  subjects: readonly string[],
  seconds: number,
  cap: number
) =>
  select(
    db,
    EventRow,
    sql`select ${eventColumns(wholeOrg(orgId), LATEST)} from ledger.events e
      where ${visible(wholeOrg(orgId), LATEST)}
        and not e.subject = any(${textArray(subjects)})
        and exists (
          select 1 from ledger.events t
          where t.org_id = ${orgId} and t.subject = any(${textArray(subjects)})
            and t.key_scope = e.key_scope
            and e.occurred_at between t.occurred_at - ${seconds} * interval '1 second'
              and t.occurred_at + ${seconds} * interval '1 second')
      order by e.occurred_at, e.id limit ${cap}`
  );

export const keyedEvents = (
  db: LedgerReader,
  orgId: string,
  subjects: readonly string[],
  patterns: readonly string[],
  cap: number
) => {
  const envelope = sql`g.org_id = ${orgId} and g.origin = 'envelope' and g.until_seq is null`;
  return select(
    db,
    EventRow,
    sql`with keys(ref) as (
        select unnest(${textArray(subjects)})
        union
        select v.ref from ledger.events t
        join ledger.edges g on ${envelope} and g.event_id = t.id
        cross join lateral (values (g.from_ref), (g.to_ref)) v(ref)
        where t.org_id = ${orgId} and t.subject = any(${textArray(subjects)})),
      sharing(id) as (
        select g.event_id from keys k join ledger.edges g on ${envelope} and g.from_ref = k.ref
        union
        select g.event_id from keys k join ledger.edges g on ${envelope} and g.to_ref = k.ref)
      select ${eventColumns(wholeOrg(orgId), LATEST)} from ledger.events e
      where ${visible(wholeOrg(orgId), LATEST)}
        and not e.subject = any(${textArray(subjects)})
        and e.subject like any(${textArray(patterns)})
        and (e.subject in (select ref from keys) or e.id in (select id from sharing))
      order by e.occurred_at desc, e.id limit ${cap}`
  );
};

export const referenceEvents = (
  db: LedgerReader,
  orgId: string,
  subjects: readonly string[],
  linearCap: number
) =>
  select(
    db,
    EventRow,
    sql`select found.*
      from unnest(${textArray(subjects)}) as s(subject)
      cross join lateral (
        select ${bareEventColumns(LATEST)} from ledger.events e
        where e.subject = s.subject and ${visible(wholeOrg(orgId), LATEST)}
        order by e.occurred_at, e.id
        limit case when starts_with(s.subject, 'linear:') then ${linearCap} else 1 end
      ) found
      order by found.subject, found.occurred_at, found.id`
  );

export const seenScopes = (
  db: LedgerReader,
  orgId: string,
  scopes: readonly string[]
) =>
  select(
    db,
    Scope,
    sql`select s.scope from unnest(${textArray(scopes)}) as s(scope)
      where exists (
        select 1 from ledger.events e
        where e.org_id = ${orgId} and e.subject >= s.scope and e.subject < s.scope || chr(1114111)
          and starts_with(e.subject, s.scope))`
  );

export const multipleLinearSources = (db: LedgerReader, orgId: string) =>
  select(
    db,
    Schema.Struct({ multiple: Schema.Boolean }),
    sql`select exists (
      select 1 from (
        select source_id from ledger.linear_installs
        where org_id = ${orgId} and state = 'active'
        union
        select source_id from ledger.events e
        where ${visible(wholeOrg(orgId), LATEST)}
          and e.subject >= 'linear:' and e.subject < 'linear:' || chr(1114111)
          and starts_with(e.subject, 'linear:')
      ) identities offset 1
    ) as multiple`
  ).pipe(Effect.map(([row]) => row?.multiple ?? true));
