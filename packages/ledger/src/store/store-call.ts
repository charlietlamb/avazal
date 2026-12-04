import type { SQL } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { UnknownException } from "effect/Cause";
import { StoreUnavailable } from "../schema/errors";
import type { LedgerDb } from "./ledger-db";

const STATEMENT_TIMEOUT = "57014";

const codeOf = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null) {
    return;
  }
  const { code, cause } = error as { code?: unknown; cause?: unknown };
  return typeof code === "string" ? code : codeOf(cause);
};

const unavailable = <A>(call: Effect.Effect<A, UnknownException>) =>
  call.pipe(
    Effect.tapError((failure) =>
      Effect.logError("ledger store call failed").pipe(
        Effect.annotateLogs({ code: codeOf(failure.error) ?? "unknown" })
      )
    ),
    Effect.mapError(
      () =>
        new StoreUnavailable({ hint: "The ledger store failed; retry shortly" })
    )
  );

export const storeCall = <A>(run: () => Promise<A>) =>
  unavailable(Effect.tryPromise(run));

export const boxedCall = <A>(run: () => Promise<A>) =>
  unavailable(
    Effect.tryPromise(run).pipe(
      Effect.asSome,
      Effect.catchIf(
        (failure) => codeOf(failure.error) === STATEMENT_TIMEOUT,
        () => Effect.succeedNone
      )
    )
  );

export const rowsOf = <A, I>(row: Schema.Schema<A, I>) =>
  Schema.decodeUnknownSync(Schema.Array(row));

export const decodeRows =
  <A, I>(row: Schema.Schema<A, I>) =>
  (rows: unknown) =>
    Effect.orDie(Schema.decodeUnknown(Schema.Array(row))(rows));

export const select = <A, I>(
  db: LedgerDb,
  row: Schema.Schema<A, I>,
  query: SQL
) =>
  storeCall(() => db.execute(query)).pipe(
    Effect.flatMap(({ rows }) => decodeRows(row)(rows))
  );

export const selectOne = <A, I>(
  db: LedgerDb,
  row: Schema.Schema<A, I>,
  query: SQL
) => Effect.map(select(db, row, query), (rows) => Option.fromNullable(rows[0]));
