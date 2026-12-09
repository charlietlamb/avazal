import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { makeDatabase } from "@avazal/db-client/make-database";
import {
  overviewQuery,
  workspacesQuery,
} from "@avazal/ledger/store/staff/metrics-query";
import { sql } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { Effect, Layer, Schema } from "effect";
import type { StaffConfig } from "./config";
import {
  Overview,
  type StaffMetrics,
  utcWindow,
  WORKSPACE_PAGE_SIZE,
  Workspace,
} from "./metrics-schema";
import { encodeCursor, opaqueWorkspaceId } from "./opaque-id";

const decodeOverview = Schema.decodeUnknownSync(Schema.Tuple(Overview));
const decodeWorkspaces = Schema.decodeUnknownSync(Schema.Array(Workspace));

export const readMetrics = (
  db: ReturnType<typeof drizzle>,
  config: StaffConfig,
  now: Date,
  after?: string
) => {
  const window = utcWindow(now);
  return Effect.tryPromise(() =>
    db.transaction(
      async (tx): Promise<StaffMetrics> => {
        await tx.execute(sql`set local statement_timeout = '1500ms'`);
        await tx.execute(sql`set local lock_timeout = '300ms'`);
        await tx.execute(sql`set local jit = off`);
        const [overview] = decodeOverview(
          (await tx.execute(overviewQuery(window))).rows
        );
        const rows = decodeWorkspaces(
          (
            await tx.execute(
              workspacesQuery(window, WORKSPACE_PAGE_SIZE, after)
            )
          ).rows
        );
        const page = rows.slice(0, WORKSPACE_PAGE_SIZE);
        const last = page.at(-1);
        return {
          overview,
          workspaces: page.map(({ id, ...metrics }) => ({
            ...metrics,
            id: opaqueWorkspaceId(config, id),
          })),
          ...(rows.length > page.length && last
            ? { next: await encodeCursor(config, last.id, now) }
            : {}),
          window,
        };
      },
      { accessMode: "read only", isolationLevel: "repeatable read" }
    )
  ).pipe(Effect.withSpan("StaffMetrics.read"));
};

export const makeMetrics = (config: StaffConfig) =>
  makeDatabase({}).pipe(
    Effect.provide(
      Layer.succeed(DatabaseConfig, { url: config.database, poolMax: 1 })
    ),
    Effect.provide(DatabaseActivityLive),
    Effect.map(
      (db) => (now: Date, after?: string) => readMetrics(db, config, now, after)
    )
  );
