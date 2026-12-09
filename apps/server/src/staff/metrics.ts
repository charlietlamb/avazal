import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { makeDatabase } from "@avazal/db-client/make-database";
import { sql } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { Effect, Layer, Schema } from "effect";
import type { StaffConfig } from "./config";
import { verifyMetricsRole } from "./metrics-role";
import {
  Overview,
  type StaffMetrics,
  utcWindow,
  WORKSPACE_PAGE_SIZE,
  Workspace,
} from "./metrics-schema";
import { encodeCursor } from "./opaque-id";

const decodeOverview = Schema.decodeUnknownSync(Overview);
const decodeWorkspaces = Schema.decodeUnknownSync(Schema.Array(Workspace));

export const readMetrics = (
  db: ReturnType<typeof drizzle>,
  config: StaffConfig,
  now: Date,
  after = 0
) => {
  const window = utcWindow(now);
  const end = window.end.toISOString().slice(0, 10);
  return Effect.tryPromise(() =>
    db.transaction(
      async (tx): Promise<StaffMetrics> => {
        await tx.execute(sql`set local statement_timeout = '1500ms'`);
        await tx.execute(sql`set local lock_timeout = '300ms'`);
        await tx.execute(sql`set local jit = off`);
        const [result] = (
          await tx.execute(sql`
          select staff_metrics.overview(${end}::date) as overview,
            staff_metrics.workspaces(${end}::date, ${after}::integer) as workspaces
        `)
        ).rows;
        const overview = decodeOverview(result?.overview);
        const rows = decodeWorkspaces(result?.workspaces);
        return {
          overview,
          workspaces: rows.slice(0, WORKSPACE_PAGE_SIZE),
          ...(rows.length > WORKSPACE_PAGE_SIZE
            ? {
                next: await encodeCursor(
                  config,
                  after + WORKSPACE_PAGE_SIZE,
                  now
                ),
              }
            : {}),
          window,
        };
      },
      { accessMode: "read only", isolationLevel: "repeatable read" }
    )
  ).pipe(Effect.withSpan("StaffMetrics.read"));
};

export const makeMetricsDatabase = (config: StaffConfig) =>
  makeDatabase({}).pipe(
    Effect.provide(
      Layer.succeed(DatabaseConfig, { url: config.database, poolMax: 1 })
    ),
    Effect.provide(DatabaseActivityLive)
  );

export const makeMetrics = (config: StaffConfig) =>
  Effect.gen(function* () {
    const db = yield* makeMetricsDatabase(config);
    if (!(yield* verifyMetricsRole(db))) {
      yield* Effect.logWarning(
        "Staff dashboard disabled: restricted metrics access required"
      );
      return;
    }
    return (now: Date, after?: number) => readMetrics(db, config, now, after);
  });
