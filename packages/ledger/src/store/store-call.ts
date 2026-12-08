import type { SQL } from "drizzle-orm";
import { Effect, Option, Predicate, Schedule, Schema } from "effect";
import { StoreUnavailable } from "../schema/errors";
import type { LedgerReader } from "./ledger-db";

const STATEMENT_TIMEOUT = "57014";
const CONFLICTS = new Set(["40001", "40P01"]);

const fieldOf = (
  error: unknown,
  field: "code" | "cause" | "error" | "message"
) =>
  typeof error === "object" && error !== null
    ? (error as Record<string, unknown>)[field]
    : undefined;

const chainOf = (error: unknown): readonly unknown[] => {
  const inner = fieldOf(error, "error") ?? fieldOf(error, "cause");
  return inner === undefined ? [error] : [error, ...chainOf(inner)];
};

const codeOf = (error: unknown) =>
  chainOf(error)
    .map((link) => fieldOf(link, "code"))
    .find(Predicate.isString);

const malformed = (failure: unknown) =>
  Predicate.isTagged(fieldOf(failure, "error"), "ParseError");

const failed = (failure: unknown) =>
  Effect.flatMap(Effect.option(Effect.currentSpan), (span) => {
    const root = chainOf(failure).at(-1);
    return Effect.logError("ledger store call failed").pipe(
      Effect.annotateLogs({
        code: codeOf(failure) ?? "unknown",
        operation: Option.match(span, {
          onNone: () => "unknown",
          onSome: ({ name }) => name,
        }),
        error: String(fieldOf(root, "message") ?? root),
      })
    );
  });

export const unavailable = <A, E, R>(call: Effect.Effect<A, E, R>) =>
  call.pipe(
    Effect.catchIf(malformed, (failure) =>
      Effect.die(fieldOf(failure, "error"))
    ),
    Effect.tapError(failed),
    Effect.mapError(
      () =>
        new StoreUnavailable({ hint: "The ledger store failed; retry shortly" })
    )
  );

export const retryConflicts = <A, E, R>(call: Effect.Effect<A, E, R>) =>
  Effect.retry(call, {
    while: (failure) => CONFLICTS.has(codeOf(failure) ?? ""),
    schedule: Schedule.jittered(Schedule.exponential("10 millis")),
    times: 5,
  });

export const storeCall = <A>(run: () => Promise<A>) =>
  unavailable(Effect.tryPromise(run));

export const boxedCall = <A>(run: () => Promise<A>) =>
  unavailable(
    Effect.tryPromise(run).pipe(
      Effect.asSome,
      Effect.catchIf(
        (failure) => codeOf(failure) === STATEMENT_TIMEOUT,
        () => Effect.succeedNone
      )
    )
  );

const decoders = new WeakMap<object, (rows: unknown) => unknown>();

export const rowsOf = <A, I>(row: Schema.Schema<A, I>) => {
  const known = decoders.get(row);
  if (known) {
    return known as (rows: unknown) => readonly A[];
  }
  const decode = Schema.decodeUnknownSync(Schema.Array(row));
  decoders.set(row, decode);
  return decode;
};

export const select = <A, I>(
  db: LedgerReader,
  row: Schema.Schema<A, I>,
  query: SQL
) => storeCall(async () => rowsOf(row)((await db.execute(query)).rows));

export const selectOne = <A, I>(
  db: LedgerReader,
  row: Schema.Schema<A, I>,
  query: SQL
) => Effect.map(select(db, row, query), (rows) => Option.fromNullable(rows[0]));
