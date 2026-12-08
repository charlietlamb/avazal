import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb, LedgerReader, LedgerTx } from "../../store/ledger-db";
import {
  retryConflicts,
  selectOne,
  storeCall,
  unavailable,
} from "../../store/store-call";

const Cursor = Schema.Struct({
  seq: Schema.NumberFromString,
  epoch: Schema.NumberFromString,
});

export const eventTriggerCursor = (db: LedgerReader, orgId: string) =>
  selectOne(
    db,
    Cursor,
    sql`select seq, epoch from ledger.event_trigger_cursors where org_id = ${orgId}`
  );

export const initializeEventTriggerCursor = (db: LedgerReader, orgId: string) =>
  storeCall(() =>
    db.execute(sql`
    insert into ledger.event_trigger_cursors (org_id)
    select ${orgId} where exists (
      select 1 from ledger.triggers where org_id = ${orgId} and enabled
    )
    on conflict do nothing`)
  ).pipe(Effect.zipRight(eventTriggerCursor(db, orgId)));

export const commitEventMatches = <A>(
  db: LedgerDb,
  orgId: string,
  expected: typeof Cursor.Type,
  upTo: number,
  write: (tx: LedgerTx) => Promise<A>
) =>
  unavailable(
    retryConflicts(
      Effect.tryPromise(() =>
        db.transaction(async (tx) => {
          const advanced = await tx.execute(sql`
            update ledger.event_trigger_cursors set seq = ${upTo}
            where org_id = ${orgId} and seq = ${expected.seq} and epoch = ${expected.epoch}
              and seq < ${upTo}
            returning seq`);
          return advanced.rows.length === 0
            ? Option.none<A>()
            : Option.some(await write(tx));
        })
      )
    )
  );
