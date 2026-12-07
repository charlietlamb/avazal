import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { EventRow, eventColumns } from "../../../store/event-columns";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, selectOne, storeCall } from "../../../store/store-call";
import { visible, wholeOrg } from "../../../store/visible";

const LATEST = Number.MAX_SAFE_INTEGER;

const Seq = Schema.Struct({ seq: Schema.NumberFromString });
const Changed = Schema.Struct({
  subject: Schema.String,
  seq: Schema.NumberFromString,
});

export const markedSeq = (db: LedgerDb, orgId: string, version: string) =>
  selectOne(
    db,
    Seq,
    sql`with rebuilt as (
        insert into ledger.link_marks (org_id, linker_version) values (${orgId}, ${version})
        on conflict (org_id) do update set seq = 0, linker_version = excluded.linker_version
          where ledger.link_marks.linker_version is distinct from excluded.linker_version
        returning seq)
      select seq::text as seq from rebuilt
      union all
      select seq::text as seq from ledger.link_marks
        where org_id = ${orgId} and not exists (select 1 from rebuilt)`
  ).pipe(
    Effect.map(Option.match({ onNone: () => 0, onSome: ({ seq }) => seq }))
  );

export const changedSubjects = (
  db: LedgerDb,
  orgId: string,
  after: number,
  upTo: number,
  limit: number
) =>
  select(
    db,
    Changed,
    sql`select e.subject, e.seq::text as seq from ledger.events e
      where e.org_id = ${orgId} and e.seq > ${after} and e.seq <= ${upTo}
      order by e.seq limit ${limit}`
  );

export const citingEvents = (
  db: LedgerDb,
  orgId: string,
  arrival: { readonly subject: string; readonly after: number },
  terms: SQL,
  limit: number
) =>
  select(
    db,
    EventRow,
    sql`with arrival as (
        select min(seq) as seq, min(occurred_at) as at from ledger.events
        where org_id = ${orgId} and subject = ${arrival.subject})
      select ${eventColumns(wholeOrg(orgId), LATEST)} from ledger.events e, arrival a
      where a.seq > ${arrival.after} and e.seq < a.seq and e.occurred_at >= a.at
        and e.subject <> ${arrival.subject} and ${visible(wholeOrg(orgId), LATEST)} and ${terms}
      order by e.seq desc limit ${limit}`
  );

export const saveMark = (db: LedgerDb, orgId: string, seq: number) =>
  storeCall(() =>
    db.execute(sql`
      insert into ledger.link_marks (org_id, seq) values (${orgId}, ${seq})
      on conflict (org_id) do update set seq = greatest(ledger.link_marks.seq, excluded.seq)`)
  );
