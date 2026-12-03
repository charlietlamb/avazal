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

const resetSql = (db: Database["Type"]) =>
  Effect.promise(() => db.execute(sql`select pg_stat_statements_reset()`));

const sqlRows = (db: Database["Type"]) =>
  Effect.map(
    Effect.promise(() =>
      db.execute<{ calls: number; ms: number; label: string }>(sql`
      select sum(calls)::int as calls, sum(total_exec_time)::float as ms,
        regexp_replace(query, '[[:space:]]+', ' ', 'g') as label
      from pg_stat_statements
      where dbid = (select oid from pg_database where datname = current_database())
        and query not ilike '%pg_stat_statements%'
        and query not ilike '%bench_probe%'
        and upper(query) not in ('BEGIN', 'COMMIT', 'ROLLBACK')
      group by label
    `)
    ),
    ({ rows }) => rows
  );

export const measureIn =
  (db: Database["Type"]) =>
  <A, E, R>(phase: Effect.Effect<A, E, R>) =>
    Effect.gen(function* () {
      yield* resetSql(db);
      const outcome = yield* timed(phase);
      return { ...outcome, sql: yield* sqlRows(db) };
    });

type Phase = Effect.Effect.Success<ReturnType<ReturnType<typeof measureIn>>>;

const isQuotaRead = (label: string) =>
  label.startsWith("select count(*)") &&
  label.includes('from "agent_runs" where') &&
  label.includes('"agent_runs"."trigger_id" = ') &&
  label.includes('"agent_runs"."created_at" >= ');

export const summarizePhase = (items: readonly Phase[]) => {
  const queries = new Map<string, { calls: number; ms: number }>();
  for (const item of items) {
    for (const { label, calls, ms } of item.sql) {
      const count = queries.get(label) ?? { calls: 0, ms: 0 };
      count.calls += calls;
      count.ms += ms;
      queries.set(label, count);
    }
  }
  const rows = [...queries].map(([label, count]) => ({
    ...count,
    ms: Math.round(count.ms * PRECISION) / PRECISION,
    label: label.slice(0, 180),
  }));
  return {
    batchWallMs: percentiles(items.map(({ ms }) => ms)),
    statements: rows.reduce((total, row) => total + row.calls, 0),
    quotaReads: [...queries].reduce(
      (total, [label, { calls }]) => total + (isQuotaRead(label) ? calls : 0),
      0
    ),
    mostCalled: rows
      .toSorted((a, b) => b.calls - a.calls || a.label.localeCompare(b.label))
      .slice(0, 3),
    mostSqlTime: rows
      .toSorted((a, b) => b.ms - a.ms || a.label.localeCompare(b.label))
      .slice(0, 3),
  };
};

export const timed = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const start = performance.now();
    const value = yield* work;
    return { value, ms: performance.now() - start };
  });
