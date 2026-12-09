import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb, LedgerReader, LedgerTx } from "./ledger-db";
import { rowsOf, selectOne } from "./store-call";

export const TAIL_CHANNEL = "ledger_tail";

const SeqRow = Schema.Struct({ seq: Schema.NumberFromString });

export const lockWatermark = async (tx: LedgerTx, orgId: string) => {
  await tx.execute(
    sql`insert into ledger.watermarks (org_id) values (${orgId}) on conflict do nothing`
  );
  const { rows } = await tx.execute(
    sql`select seq from ledger.watermarks where org_id = ${orgId} for update`
  );
  return rowsOf(SeqRow)(rows)[0]?.seq ?? 0;
};

const raiseWatermark = (tx: LedgerTx, orgId: string, seq: number) =>
  tx.execute(
    sql`update ledger.watermarks set seq = greatest(seq, ${seq}) where org_id = ${orgId}`
  );

const notifyTail = (tx: LedgerTx, orgId: string) =>
  tx.execute(sql`select pg_notify(${TAIL_CHANNEL}, ${orgId})`);

export const readWatermark = (db: LedgerReader, orgId: string) =>
  selectOne(
    db,
    SeqRow,
    sql`select seq from ledger.watermarks where org_id = ${orgId}`
  ).pipe(
    Effect.map(Option.match({ onNone: () => 0, onSome: (row) => row.seq }))
  );

export type SeqRun<A> = (
  tx: LedgerTx,
  floor: number
) => Promise<{ readonly seq: number; readonly result: A }>;

export const seqWrite = <A>(db: LedgerDb, orgId: string, run: SeqRun<A>) =>
  db.transaction(async (tx) => {
    const floor = await lockWatermark(tx, orgId);
    const { seq, result } = await run(tx, floor);
    if (seq > floor) {
      await raiseWatermark(tx, orgId, seq);
      await notifyTail(tx, orgId);
    }
    return result;
  });
