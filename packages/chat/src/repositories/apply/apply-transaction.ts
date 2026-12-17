import { pgErrorCode } from "@avazal/db-client/pg-error";
import { Duration, Effect, identity } from "effect";
import type { Db, Tx } from "../db/tx";
import type { MeasureLock } from "./apply-locks";

const RETRIES = 3;
const RETRYABLE = new Set(["40001", "40P01", "23503"]);

const retryableSqlState = (error: unknown) => {
  const code = pgErrorCode(error);
  return code !== undefined && RETRYABLE.has(code) ? code : undefined;
};

const millisBetween = (from: bigint, to: bigint) =>
  Duration.toMillis(Duration.nanos(to - from));

export const applyTransaction = <A>(
  db: Db,
  run: (tx: Tx, firstAttempt: boolean, measureLock: MeasureLock) => Promise<A>
) =>
  Effect.gen(function* () {
    const clock = yield* Effect.clock;
    const now = () => clock.unsafeCurrentTimeNanos();
    let attempts = 0;
    return yield* Effect.suspend(() => {
      const attempt = ++attempts;
      const prefix = `transaction.attempt.${attempt}`;
      let started = 0n;
      let finished = 0n;
      let entered: bigint | undefined;
      let bodyReturned: bigint | undefined;
      let advisoryLockMillis: number | undefined;

      const measureLock: MeasureLock = async (query) => {
        const lockStarted = now();
        try {
          await query();
        } finally {
          advisoryLockMillis = millisBetween(lockStarted, now());
        }
      };

      const annotate = (
        outcome: "returned" | "retry" | "failed",
        sqlState?: string
      ) =>
        Effect.annotateCurrentSpan({
          [`${prefix}.outcome`]: outcome,
          [`${prefix}.millis`]: millisBetween(started, finished),
          ...(entered === undefined
            ? {}
            : {
                [`${prefix}.checkoutAndBeginMillis`]: millisBetween(
                  started,
                  entered
                ),
              }),
          ...(advisoryLockMillis === undefined
            ? {}
            : { [`${prefix}.advisoryLockMillis`]: advisoryLockMillis }),
          ...(outcome === "returned" && bodyReturned !== undefined
            ? {
                [`${prefix}.returnMillis`]: millisBetween(
                  bodyReturned,
                  finished
                ),
              }
            : {}),
          ...(sqlState === undefined
            ? {}
            : { [`${prefix}.sqlState`]: sqlState }),
        });

      return Effect.tryPromise({
        try: async () => {
          started = now();
          try {
            return await db.transaction(async (tx) => {
              entered = now();
              const value = await run(tx, attempt === 1, measureLock);
              bodyReturned = now();
              return value;
            });
          } finally {
            finished = now();
          }
        },
        catch: identity,
      }).pipe(
        Effect.tapBoth({
          onSuccess: () => annotate("returned"),
          onFailure: (error) => {
            const sqlState = retryableSqlState(error);
            return annotate(
              sqlState !== undefined && attempt <= RETRIES ? "retry" : "failed",
              sqlState
            );
          },
        })
      );
    }).pipe(
      Effect.retry({
        times: RETRIES,
        while: (error) => retryableSqlState(error) !== undefined,
      })
    );
  });
