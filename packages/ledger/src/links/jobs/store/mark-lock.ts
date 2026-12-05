import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Effect } from "effect";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { retryConflicts, unavailable } from "../../../store/store-call";

const connect = (db: LedgerDb) => db.$client.connect();

type Client = Awaited<ReturnType<typeof connect>>;

const keyOf = (orgId: string) => sql`hashtext(${`ledger.link_jobs:${orgId}`})`;

const bounded = sql`set local statement_timeout = '30s'`;

const on = (client: Client) => drizzle(client, { schema: {} });

const take = async (db: LedgerDb, orgId: string) => {
  const client = await connect(db);
  try {
    await on(client).transaction(async (tx) => {
      await tx.execute(bounded);
      await tx.execute(sql`select pg_advisory_lock(${keyOf(orgId)})`);
    });
    return client;
  } catch (error) {
    client.release(true);
    throw error;
  }
};

const give = async (client: Client, orgId: string) => {
  try {
    await on(client).execute(sql`select pg_advisory_unlock(${keyOf(orgId)})`);
    client.release();
  } catch {
    client.release(true);
  }
};

export const lockedForMarks = <A>(
  db: LedgerDb,
  orgId: string,
  run: (tx: LedgerTx) => Promise<A>
) =>
  Effect.acquireUseRelease(
    Effect.tryPromise(() => take(db, orgId)),
    (client) =>
      retryConflicts(
        Effect.uninterruptible(
          Effect.tryPromise(() =>
            on(client).transaction(
              async (tx) => {
                await tx.execute(sql`set local jit = off`);
                await tx.execute(bounded);
                return run(tx);
              },
              { isolationLevel: "repeatable read" }
            )
          )
        )
      ),
    (client) => Effect.promise(() => give(client, orgId))
  ).pipe(unavailable);
