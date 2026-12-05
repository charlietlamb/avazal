import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, selectOne, storeCall } from "../../../store/store-call";

const Seq = Schema.Struct({ seq: Schema.NumberFromString });
const Changed = Schema.Struct({
  subject: Schema.String,
  seq: Schema.NumberFromString,
});

export const markedSeq = (db: LedgerDb, orgId: string) =>
  selectOne(
    db,
    Seq,
    sql`select seq::text as seq from ledger.link_marks where org_id = ${orgId}`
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

export const saveMark = (db: LedgerDb, orgId: string, seq: number) =>
  storeCall(() =>
    db.execute(sql`
      insert into ledger.link_marks (org_id, seq) values (${orgId}, ${seq})
      on conflict (org_id) do update set seq = greatest(ledger.link_marks.seq, excluded.seq)`)
  );
