import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { type SQL, sql } from "drizzle-orm";
import { Cause, Effect, Exit, Fiber, Runtime, Schema } from "effect";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { rowsOf, unavailable } from "../../store/store-call";
import { type SeqRun, seqWrite } from "../../store/watermark";

export type Run = <A>(effect: Effect.Effect<A, never, Cipher>) => Promise<A>;

export const sealedSeqWrite = <A>(
  db: LedgerDb,
  orgId: string,
  write: (run: Run) => SeqRun<A>
) =>
  Effect.flatMap(Effect.runtime<Cipher>(), (runtime) => {
    const attempt = (): Effect.Effect<A, unknown> =>
      Effect.suspend(() => {
        const loading: Fiber.RuntimeFiber<unknown, unknown>[] = [];
        const run: Run = (effect) => {
          const exit = Runtime.runSyncExit(runtime)(effect);
          if (Exit.isSuccess(exit)) {
            return Promise.resolve(exit.value);
          }
          const failure = Cause.squash(exit.cause);
          if (Runtime.isAsyncFiberException(failure)) {
            loading.push(failure.fiber);
          }
          return Promise.reject(Runtime.makeFiberFailure(exit.cause));
        };
        return Effect.tryPromise(() => seqWrite(db, orgId, write(run))).pipe(
          Effect.catchIf(
            () => loading.length > 0,
            () => Effect.zipRight(Fiber.joinAll(loading), attempt())
          )
        );
      });
    return unavailable(attempt());
  });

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
