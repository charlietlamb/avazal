import { DatabasePool } from "@avazal/db/client";
import {
  overviewQuery,
  workspacesQuery,
} from "@avazal/ledger/store/staff/metrics-query";
import {
  Overview,
  utcWindow,
  WORKSPACE_PAGE_SIZE,
  Workspace,
} from "@avazal/schema/staff/metrics";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { Effect, Schema } from "effect";
import type { StaffConfig } from "./config";
import { encodeCursor, workspaceLabelKey } from "./opaque-id";

interface MetricsRow {
  overview: unknown;
  workspaces: unknown;
}

const decodeOverview = Schema.decodeUnknownSync(Overview);
const decodeWorkspaces = Schema.decodeUnknownSync(Schema.Array(Workspace));

const dialect = new PgDialect();

const metricsTransaction = (
  pool: typeof DatabasePool.Service,
  window: ReturnType<typeof utcWindow>,
  after: number,
  labelKey: Buffer
) => {
  const range = {
    start: sql`${window.start.toISOString()}::timestamptz`,
    end: sql`${window.end.toISOString()}::timestamptz`,
  };
  const query = dialect.sqlToQuery(sql`
    select (select to_jsonb(result) from (${overviewQuery(range)}) result) as overview,
      (select coalesce(jsonb_agg(result.metrics || jsonb_build_object('id', result.id)
        order by result.sort_key), '[]'::jsonb)
        from (${workspacesQuery(range, WORKSPACE_PAGE_SIZE, sql`${after}::integer`, sql`${labelKey}::bytea`)}) result
      ) as workspaces
  `);
  return Effect.tryPromise(async () => {
    const client = await pool.connect();
    let reusable = false;
    try {
      await client.query("begin read only");
      let metrics: MetricsRow | undefined;
      try {
        await client.query(`
          set local statement_timeout = '1500ms';
          set local lock_timeout = '300ms';
          set local jit = off;
          set local search_path = pg_catalog, pg_temp;
        `);
        const result = await client.query<MetricsRow>(query.sql, query.params);
        metrics = result.rows[0];
      } finally {
        const { command } = await client.query("rollback");
        reusable = command === "ROLLBACK";
      }
      if (!reusable) {
        throw new Error("Staff metrics transaction was not rolled back");
      }
      return metrics;
    } finally {
      client.release(!reusable);
    }
  });
};

const readMetrics = (
  pool: typeof DatabasePool.Service,
  config: StaffConfig,
  labelKey: Buffer,
  now: Date,
  after = 0
) =>
  Effect.gen(function* () {
    const window = utcWindow(now);
    const result = yield* metricsTransaction(pool, window, after, labelKey);
    const overview = yield* Effect.try(() => decodeOverview(result?.overview));
    const rows = yield* Effect.try(() => decodeWorkspaces(result?.workspaces));
    const next =
      rows.length > WORKSPACE_PAGE_SIZE
        ? yield* Effect.tryPromise(() =>
            encodeCursor(config, after + WORKSPACE_PAGE_SIZE, now)
          )
        : undefined;
    return {
      overview,
      workspaces: rows.slice(0, WORKSPACE_PAGE_SIZE),
      ...(next === undefined ? {} : { next }),
      window,
    };
  }).pipe(Effect.withSpan("StaffMetrics.read"));

export const makeMetrics = (config: StaffConfig) =>
  Effect.map(DatabasePool, (pool) => {
    const labelKey = workspaceLabelKey(config);
    return (now: Date, after?: number) =>
      readMetrics(pool, config, labelKey, now, after);
  });
