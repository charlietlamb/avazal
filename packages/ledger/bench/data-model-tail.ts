import { PgClient } from "@effect/sql-pg";
import { Effect, Fiber, Queue, Ref, Stream } from "effect";
import { LocalPostgresLive } from "../src/postgres/local";

const channel = "ledger_dm_tail";

const setup = (sql: PgClient.PgClient) =>
  Effect.gen(function* () {
    yield* sql`CREATE SCHEMA IF NOT EXISTS ledger_dm`;
    yield* sql`DROP TABLE IF EXISTS ledger_dm.tail`;
    yield* sql`CREATE TABLE ledger_dm.tail (seq bigserial PRIMARY KEY)`;
  });

const commit = (sql: PgClient.PgClient) =>
  sql<{ seq: string }>`
    WITH written AS (INSERT INTO ledger_dm.tail DEFAULT VALUES RETURNING seq)
    SELECT seq::text, pg_notify(${channel}, seq::text) FROM written`.pipe(
    Effect.map(([row]) => Number(row.seq))
  );

const catchUp = (
  sql: PgClient.PgClient,
  cursor: Ref.Ref<number>,
  seen: Ref.Ref<ReadonlySet<number>>
) =>
  Effect.gen(function* () {
    const rows = yield* sql<{ seq: string }>`
      SELECT seq::text FROM ledger_dm.tail WHERE seq > ${yield* Ref.get(cursor)} ORDER BY seq`;
    const seqs = rows.map((row) => Number(row.seq));
    yield* Ref.update(seen, (set) => new Set([...set, ...seqs]));
    yield* Ref.update(cursor, (at) => Math.max(at, ...seqs));
  });

const listening = (sql: PgClient.PgClient) =>
  sql<{ n: number }>`
    SELECT count(*)::int AS n FROM pg_stat_activity
    WHERE pid <> pg_backend_pid() AND query ILIKE ${`LISTEN%${channel}%`}`.pipe(
    Effect.repeat({ until: ([row]) => row.n > 0 }),
    Effect.timeout("5 seconds")
  );

const subscriber = (sql: PgClient.PgClient) =>
  Effect.gen(function* () {
    const cursor = yield* Ref.make(0);
    const seen = yield* Ref.make<ReadonlySet<number>>(new Set());
    const notified = yield* Queue.unbounded<string>();
    const listen = Effect.gen(function* () {
      const fiber = yield* Effect.fork(
        sql
          .listen(channel)
          .pipe(
            Stream.runForEach((payload) =>
              Effect.zipRight(
                Queue.offer(notified, payload),
                catchUp(sql, cursor, seen)
              )
            )
          )
      );
      yield* listening(sql);
      return fiber;
    });
    return {
      cursor,
      seen,
      notified,
      listen,
      catchUp: catchUp(sql, cursor, seen),
    };
  });

const order = (name: "replay-then-listen" | "listen-then-replay") =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    yield* setup(sql);
    const before = yield* commit(sql);
    const tail = yield* subscriber(sql);
    let gap = 0;
    let fiber: Fiber.RuntimeFiber<void, unknown>;
    if (name === "replay-then-listen") {
      yield* tail.catchUp;
      gap = yield* commit(sql);
      fiber = yield* tail.listen;
    } else {
      fiber = yield* tail.listen;
      gap = yield* commit(sql);
      yield* tail.catchUp;
    }
    yield* Effect.sleep("500 millis");
    const seenLive = yield* Ref.get(tail.seen);
    yield* tail.catchUp;
    const afterDrain = yield* Ref.get(tail.seen);
    yield* Fiber.interrupt(fiber);
    return {
      order: name,
      committed: [before, gap],
      seenLive: [...seenLive].sort(),
      lostUntilNextNotify: [before, gap].filter((seq) => !seenLive.has(seq)),
      lostAfterDurableDrain: [before, gap].filter(
        (seq) => !afterDrain.has(seq)
      ),
      notifications: (yield* Queue.takeAll(tail.notified)).length,
    };
  });

const lockedCommit = (sql: PgClient.PgClient) =>
  sql.withTransaction(
    Effect.zipRight(
      sql`SELECT pg_advisory_xact_lock(hashtext(${channel}))`,
      commit(sql)
    )
  );

const concurrent = (commits: number, locked: boolean) =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    yield* setup(sql);
    const tail = yield* subscriber(sql);
    const write = locked ? lockedCommit(sql) : commit(sql);
    const writer = yield* Effect.fork(
      Effect.forEach(
        Array.from({ length: commits }, (_, i) => i),
        () => write,
        { concurrency: 4 }
      )
    );
    yield* Effect.sleep("5 millis");
    const fiber = yield* tail.listen;
    yield* tail.catchUp;
    const written = yield* Fiber.join(writer);
    yield* Effect.sleep("500 millis");
    const seen = yield* Ref.get(tail.seen);
    yield* Fiber.interrupt(fiber);
    return {
      order: "listen-then-replay",
      writers: 4,
      commitOrderLock: locked,
      commits,
      lost: written.filter((seq) => !seen.has(seq)).length,
    };
  });

const run = Effect.gen(function* () {
  return {
    channel,
    cases: [
      yield* order("replay-then-listen"),
      yield* order("listen-then-replay"),
    ],
    concurrent: [yield* concurrent(2000, false), yield* concurrent(2000, true)],
  };
});

await Effect.runPromise(
  run.pipe(
    Effect.provide(LocalPostgresLive),
    Effect.flatMap((result) =>
      Effect.promise(() =>
        Bun.write(Bun.stdout, `${JSON.stringify(result, null, 2)}\n`)
      )
    )
  )
);
