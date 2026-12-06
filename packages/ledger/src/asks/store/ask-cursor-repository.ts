import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerReader } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";

const Cursor = Schema.Struct({
  seq: Schema.NumberFromString,
  epoch: Schema.NumberFromString,
});

const epochOf = (judge: boolean) => (judge ? 3 : 1);

export const rebuildBehind = (
  db: LedgerReader,
  orgId: string,
  judge: boolean
) =>
  db.execute(sql`
    with behind as (
      update ledger.ask_cursors set seq = 0, epoch = ${epochOf(judge)}
      where org_id = ${orgId} and epoch < ${epochOf(judge)}
      returning org_id)
    delete from ledger.asks a using behind where a.org_id = behind.org_id`);

export const askedSeq = async (
  db: LedgerReader,
  orgId: string,
  judge: boolean
) => {
  const cursor = rowsOf(Cursor)(
    (
      await db.execute(
        sql`select seq::text as seq, epoch::text as epoch from ledger.ask_cursors where org_id = ${orgId}`
      )
    ).rows
  )[0];
  if (cursor === undefined || cursor.epoch < epochOf(judge)) {
    return 0;
  }
  return cursor.seq;
};

export const saveCursor = (
  db: LedgerReader,
  orgId: string,
  seq: number,
  judge: boolean
) =>
  db.execute(sql`
    insert into ledger.ask_cursors (org_id, seq, epoch) values (${orgId}, ${seq}, ${epochOf(judge)})
    on conflict (org_id) do update set
      seq = case when excluded.epoch > ledger.ask_cursors.epoch
        then excluded.seq else greatest(ledger.ask_cursors.seq, excluded.seq) end,
      epoch = greatest(ledger.ask_cursors.epoch, excluded.epoch)`);
