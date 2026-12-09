import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { makeMetrics } from "../../src/staff/metrics";
import { metricsBootstrap } from "../../src/staff/metrics-bootstrap";
import {
  STAFF_METRICS_ROLE,
  setMetricsRole,
} from "../../src/staff/metrics-role";
import { decodeCursor } from "../../src/staff/opaque-id";
import {
  config,
  execute,
  makeRuntimeMetrics,
  now,
  readPage,
  StaffDatabase,
  StaffRuntime,
} from "./metrics-fixtures";

const opaqueId = /^[a-f0-9]{16}$/;

it.effect(
  "the shared login can only access staff aggregates after switching roles",
  () =>
    Effect.gen(function* () {
      const { db, role } = yield* StaffRuntime;
      expect(yield* makeMetrics(config)).toBeUndefined();
      const identity = () =>
        db.$client.query(`
          select current_user as role, pg_backend_pid() as pid,
                 current_setting('transaction_read_only') as read_only,
                 count(*)::int from public.organization
        `);
      const noInheritance = yield* Effect.flip(
        Effect.tryPromise(() =>
          db.$client.query("select staff_metrics.overview('2025-02-12')")
        )
      );
      expect(noInheritance.cause).toMatchObject({ code: "42501" });
      const before = (yield* Effect.promise(identity)).rows[0];
      expect(before).toMatchObject({ role, read_only: "off" });
      yield* readPage();
      expect((yield* Effect.promise(identity)).rows[0]).toEqual(before);

      for (const query of [
        "select user_id from public.member",
        "select private_to from ledger.sources",
        "select key from staff_metrics.workspace_label",
        "delete from public.organization",
      ]) {
        const denied = yield* Effect.flip(
          Effect.tryPromise(() =>
            db.transaction(async (tx) => {
              await tx.execute(sql.raw(setMetricsRole));
              await tx.execute(sql.raw(query));
            })
          )
        );
        expect(denied.cause).toMatchObject({ cause: { code: "42501" } });
      }
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "the dashboard fails closed before reading metrics when access drifts",
  () =>
    Effect.gen(function* () {
      const { db, role } = yield* StaffRuntime;
      const read = yield* makeRuntimeMetrics;
      if (!read) {
        return yield* Effect.dieMessage("Expected working staff metrics");
      }
      const restricted = sql.identifier(STAFF_METRICS_ROLE);
      const runtime = sql.identifier(role);
      const ownerDb = yield* Database;
      const mutations = [
        sql`grant select (user_id) on public.member to ${restricted}`,
        sql`grant ${restricted} to ${runtime} with inherit true`,
        sql`revoke ${restricted} from ${runtime}`,
        sql`grant pg_read_all_data to ${restricted} with inherit false`,
        sql`alter role ${restricted} login`,
      ];
      for (const mutation of mutations) {
        yield* execute(mutation);
        expect(yield* makeRuntimeMetrics).toBeUndefined();
        expect(yield* Effect.flip(read(now))).toBeDefined();
        const current = yield* Effect.promise(() =>
          db.$client.query(`select current_user as role,
            current_setting('transaction_read_only') as read_only`)
        );
        expect(current.rows[0]).toMatchObject({ role, read_only: "off" });

        if (mutation === mutations[3]) {
          yield* execute(sql`revoke pg_read_all_data from ${restricted}`);
        }
        yield* Effect.promise(() =>
          ownerDb.transaction((tx) => tx.execute(metricsBootstrap(role)))
        );
        expect(yield* makeRuntimeMetrics).toBeDefined();
      }
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect("the restricted functions return ordered opaque pages", () =>
  Effect.gen(function* () {
    yield* execute(sql`
      insert into public.organization (id, name, slug, created_at)
      select 'synthetic-' || i, 'private label', 'synthetic-' || i, now()
      from generate_series(1, 11) i`);
    const first = yield* readPage();
    const after = yield* Effect.promise(() =>
      decodeCursor(config, first.next ?? "", now)
    );
    expect(after).toBe(8);
    const second = yield* readPage(after);
    expect(first.workspaces).toHaveLength(8);
    expect(second.workspaces).toHaveLength(3);
    expect(second.next).toBeUndefined();
    const ids = [...first.workspaces, ...second.workspaces].map(({ id }) => id);
    expect(new Set(ids).size).toBe(11);
    expect(ids.every((id) => opaqueId.test(id))).toBe(true);
    expect((yield* readPage()).workspaces).toEqual(first.workspaces);
    expect((yield* readPage(2001)).workspaces).toEqual([]);
  }).pipe(Effect.provide(StaffDatabase))
);
