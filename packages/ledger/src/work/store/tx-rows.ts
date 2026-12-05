import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { type SQL, sql } from "drizzle-orm";
import { type Effect, Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";

export type Run = <A>(effect: Effect.Effect<A, never, Cipher>) => Promise<A>;

export const txRows = async <A, I>(
  tx: LedgerTx,
  row: Schema.Schema<A, I>,
  query: SQL
) => rowsOf(row)((await tx.execute(query)).rows);

const Taken = Schema.Struct({ seq: Schema.NumberFromString });

const takeSeq = async (tx: LedgerTx) =>
  (await txRows(tx, Taken, sql`select nextval('ledger.seq')::text as seq`))[0]
    ?.seq ?? 0;

export type NextSeq = () => Promise<number>;

export const lazySeq = (tx: LedgerTx) => {
  let taken: Promise<number> | undefined;
  const next: NextSeq = () => {
    taken ??= takeSeq(tx);
    return taken;
  };
  return { next, taken: () => taken ?? Promise.resolve(0) };
};
