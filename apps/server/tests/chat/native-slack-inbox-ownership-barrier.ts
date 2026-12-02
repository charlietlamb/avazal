import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import { type SQL, sql } from "drizzle-orm";
import { Effect, Schedule } from "effect";

export const holdDatabaseLock = (lock: SQL) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const held = Promise.withResolvers<number>();
    const finish = Promise.withResolvers<void>();
    const transaction = yield* Effect.acquireRelease(
      Effect.sync(() => {
        const pending = db.transaction(async (tx) => {
          await tx.execute(lock);
          const { rows } = await tx.execute<{ pid: number }>(
            sql`select pg_backend_pid() as pid`
          );
          const [backend] = rows;
          if (!backend) {
            throw new Error("Missing barrier backend");
          }
          held.resolve(backend.pid);
          await finish.promise;
        });
        pending.catch(held.reject);
        return pending;
      }),
      (pending) =>
        Effect.promise(() => {
          finish.resolve();
          return pending;
        })
    );
    const pid = yield* Effect.promise(() => held.promise).pipe(
      Effect.timeout("5 seconds")
    );
    return {
      pid,
      release: Effect.promise(() => {
        finish.resolve();
        return transaction;
      }),
    };
  });

export const waitForBlockedBy = (pid: number) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { rows } = yield* Effect.promise(() =>
      db.execute<{ pid: number }>(
        sql`select pid from pg_stat_activity where ${pid}::int = any(pg_blocking_pids(pid))`
      )
    );
    const [waiter] = rows;
    return waiter
      ? yield* Effect.succeed(waiter.pid)
      : yield* Effect.fail("No transaction reached the Postgres barrier");
  }).pipe(
    Effect.retry({
      times: 500,
      schedule: Schedule.spaced("10 millis"),
    })
  );

export const rejectChatWrites = Effect.gen(function* () {
  const db = yield* Database;
  yield* Effect.acquireRelease(
    Effect.promise(() =>
      db.execute(
        sql`alter table ${chatMessage} add constraint reject_ownership_write check (false) not valid`
      )
    ),
    () =>
      Effect.promise(() =>
        db.execute(
          sql`alter table ${chatMessage} drop constraint reject_ownership_write`
        )
      )
  );
});
