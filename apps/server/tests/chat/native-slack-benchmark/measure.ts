import type { Database } from "@avazal/db/client";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

const PRECISION = 100;

export const percentiles = (samples: readonly number[]) => {
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (quantile: number) => {
    const value = sorted[Math.ceil(sorted.length * quantile) - 1];
    return value === undefined
      ? null
      : Math.round(value * PRECISION) / PRECISION;
  };
  return { n: sorted.length, p50: at(0.5), p95: at(0.95) };
};

export const initSql = (db: Database["Type"]) =>
  Effect.promise(() => db.execute(sql`create extension pg_stat_statements`));

export const resetSql = (db: Database["Type"]) =>
  Effect.promise(() => db.execute(sql`select pg_stat_statements_reset()`));

export const sqlTotals = (db: Database["Type"]) =>
  Effect.gen(function* () {
    const { rows } = yield* Effect.promise(() =>
      db.execute<{ calls: number; ms: number; label: string }>(sql`
        select sum(calls)::int as calls, round(sum(total_exec_time)::numeric, 2)::float as ms,
          left(regexp_replace(query, '[[:space:]]+', ' ', 'g'), 160) as label
        from pg_stat_statements
        where dbid = (select oid from pg_database where datname = current_database())
          and query not ilike '%pg_stat_statements%'
          and query not ilike '%bench_probe%'
          and upper(query) not in ('BEGIN', 'COMMIT', 'ROLLBACK')
        group by label
        order by calls desc, label
      `)
    );
    return {
      statements: rows.reduce((total, row) => total + row.calls, 0),
      mostCalled: rows.slice(0, 5),
      mostSqlTime: rows.toSorted((a, b) => b.ms - a.ms).slice(0, 5),
    };
  });

export const timed = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const start = performance.now();
    const value = yield* work;
    return { value, ms: performance.now() - start };
  });
