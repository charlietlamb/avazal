import { DatabasePool } from "@avazal/db/client";
import { organizationsQuery } from "@avazal/ledger/store/staff/metrics-query";
import { StaffOrganization, utcWindow } from "@avazal/schema/staff/metrics";
import { PgDialect } from "drizzle-orm/pg-core";
import { Effect, Schema } from "effect";

const decodeOrganizations = Schema.decodeUnknown(
  Schema.Array(StaffOrganization)
);

const dialect = new PgDialect();

const readOnly = (
  pool: typeof DatabasePool.Service,
  window: ReturnType<typeof utcWindow>
) => {
  const query = dialect.sqlToQuery(organizationsQuery(window));
  return Effect.tryPromise(async () => {
    const client = await pool.connect();
    let reusable = false;
    try {
      await client.query("begin read only");
      try {
        await client.query(`
          set local statement_timeout = '5s';
          set local lock_timeout = '300ms';
          set local jit = off;
          set local timezone = 'UTC';
          set local search_path = pg_catalog, pg_temp;
        `);
        return (await client.query(query.sql, query.params)).rows;
      } finally {
        const { command } = await client.query("rollback");
        reusable = command === "ROLLBACK";
      }
    } finally {
      client.release(!reusable);
    }
  });
};

export const makeStaffUsage = Effect.map(
  DatabasePool,
  (pool) => (now: Date) =>
    Effect.gen(function* () {
      const window = utcWindow(now);
      const rows = yield* readOnly(pool, window);
      return { ...window, organizations: yield* decodeOrganizations(rows) };
    }).pipe(Effect.withSpan("StaffUsage.read"))
);
