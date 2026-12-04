import type { PgClient } from "@effect/sql-pg";
import { Clock, Effect } from "effect";

export const timed = <A, E, R>(run: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const start = yield* Clock.currentTimeNanos;
    const value = yield* run;
    const end = yield* Clock.currentTimeNanos;
    return { value, ms: Number(end - start) / 1e6 };
  });

export const summarize = (name: string, samples: readonly number[]) => {
  const order = [...samples].sort((a, b) => a - b);
  const percentile = (p: number) => order[Math.ceil(order.length * p) - 1];
  return {
    name,
    runs: order.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
  };
};

export const benchmark = <A, E, R>(
  name: string,
  runs: number,
  run: (i: number) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* () {
    const samples = yield* Effect.forEach(
      Array.from({ length: runs }, (_, i) => i),
      (i) => timed(run(i))
    );
    return summarize(
      name,
      samples.map(({ ms }) => ms)
    );
  });

const explain = (
  db: PgClient.PgClient,
  statement: string,
  params: readonly unknown[]
) =>
  db
    .unsafe<{ readonly "QUERY PLAN": unknown }>(
      `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${statement}`,
      params
    )
    .pipe(Effect.map(([row]) => row["QUERY PLAN"]));

export const measureSql =
  (sql: PgClient.PgClient, runs: number) =>
  (q: { name: string; sql: string; params: readonly unknown[] }) =>
    Effect.gen(function* () {
      const statement = sql.unsafe(q.sql, q.params);
      yield* Effect.repeatN(statement, 2);
      const timing = yield* benchmark(q.name, runs, () => statement);
      const plan = yield* explain(sql, q.sql, q.params);
      return { ...timing, plan };
    });

interface Compiled {
  readonly compile: () => readonly [string, readonly unknown[]];
}

export const explainStatement = (
  db: PgClient.PgClient,
  statement: Compiled
) => {
  const [query, params] = statement.compile();
  return explain(db, query, params);
};

export const measureStatement = (
  db: PgClient.PgClient,
  runs: number,
  name: string,
  statement: Compiled
) => {
  const [sql, params] = statement.compile();
  return measureSql(db, runs)({ name, sql, params });
};
