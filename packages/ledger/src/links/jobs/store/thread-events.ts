import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { EventRow, eventColumns } from "../../../store/event-columns";
import type { LedgerReader } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select } from "../../../store/store-call";
import { effectiveEdge, visible, wholeOrg } from "../../../store/visible";

const LATEST = Number.MAX_SAFE_INTEGER;

const Member = Schema.Struct({ subject: Schema.String });
const Seen = Schema.Struct({
  subject: Schema.String,
  at: Schema.NumberFromString,
});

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

export const firstSeen = (
  db: LedgerReader,
  orgId: string,
  subjects: readonly string[]
) =>
  select(
    db,
    Seen,
    sql`select e.subject, (extract(epoch from min(e.occurred_at)) * 1000)::int8::text as at
      from ledger.events e
      where e.subject = any(${textArray(subjects)}) and ${visible(wholeOrg(orgId), LATEST)}
      group by e.subject`
  );
