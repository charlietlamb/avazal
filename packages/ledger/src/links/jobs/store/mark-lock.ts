import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Effect } from "effect";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { retryConflicts, unavailable } from "../../../store/store-call";

const locked = async <A>(
  db: LedgerDb,
  orgId: string,
  run: (tx: LedgerTx) => Promise<A>
) => {
  const client = await db.$client.connect();
  try {
    const result = await drizzle(client, { schema: {} }).transaction(
      async (tx) => {
        await tx.execute(sql`set local jit = off`);
        await tx.execute(sql`set local statement_timeout = '30s'`);
        await tx.execute(sql`
          insert into ledger.link_marks (org_id) values (${orgId})
          on conflict (org_id) do update set epoch = ledger.link_marks.epoch + 1`);
        return run(tx);
      },
      { isolationLevel: "repeatable read" }
    );
    client.release();
    return result;
  } catch (error) {
    client.release(true);
    throw error;
  }
};

export const lockedForMarks = <A>(
  db: LedgerDb,
  orgId: string,
  run: (tx: LedgerTx) => Promise<A>
) =>
  retryConflicts(
    Effect.uninterruptible(Effect.tryPromise(() => locked(db, orgId, run)))
  ).pipe(unavailable);
