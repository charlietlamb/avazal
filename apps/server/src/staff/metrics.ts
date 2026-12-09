import { DatabasePool } from "@avazal/db/client";
import {
  Overview,
  utcWindow,
  WORKSPACE_PAGE_SIZE,
  Workspace,
} from "@avazal/schema/staff/metrics";
import { Effect, Schema } from "effect";
import type { StaffConfig } from "./config";
import { restrictedMetricsRole, setMetricsRole } from "./metrics-role";
import { encodeCursor } from "./opaque-id";

interface MetricsRow {
  overview: unknown;
  workspaces: unknown;
}

const decodeOverview = Schema.decodeUnknownSync(Overview);
const decodeWorkspaces = Schema.decodeUnknownSync(Schema.Array(Workspace));

const metricsTransaction = (
  pool: typeof DatabasePool.Service,
  page?: { end: string; after: number }
) =>
  Effect.tryPromise(async () => {
    const client = await pool.connect();
    let reusable = false;
    try {
      await client.query("begin isolation level repeatable read read only");
      let metrics: MetricsRow | undefined;
      try {
        await client.query(`
          set local statement_timeout = '1500ms';
          set local lock_timeout = '300ms';
          set local jit = off;
          set local search_path = pg_catalog, pg_temp;
          ${setMetricsRole}
        `);
        const { rows } = await client.query<{ restricted: boolean }>(
          restrictedMetricsRole
        );
        if (rows[0]?.restricted !== true) {
          throw new Error("Restricted staff metrics role required");
        }
        if (page) {
          const result = await client.query<MetricsRow>(
            `select staff_metrics.overview($1::date) as overview,
              staff_metrics.workspaces($1::date, $2::integer) as workspaces`,
            [page.end, page.after]
          );
          metrics = result.rows[0];
        }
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

const readMetrics = (
  pool: typeof DatabasePool.Service,
  config: StaffConfig,
  now: Date,
  after = 0
) =>
  Effect.gen(function* () {
    const window = utcWindow(now);
    const end = window.end.toISOString().slice(0, 10);
    const result = yield* metricsTransaction(pool, { end, after });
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
  Effect.gen(function* () {
    const pool = yield* DatabasePool;
    const restricted = yield* metricsTransaction(pool).pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false),
      Effect.withSpan("StaffMetrics.verifyRole")
    );
    if (!restricted) {
      yield* Effect.logWarning(
        "Staff dashboard disabled: restricted metrics access required"
      );
      return;
    }
    return (now: Date, after?: number) => readMetrics(pool, config, now, after);
  });
