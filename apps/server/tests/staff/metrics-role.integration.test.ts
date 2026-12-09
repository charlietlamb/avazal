import { expect } from "bun:test";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { makeMetrics } from "../../src/staff/metrics";
import { metricsBootstrap } from "../../src/staff/metrics-bootstrap";
import {
  STAFF_METRICS_ROLE,
  verifyMetricsRole,
} from "../../src/staff/metrics-role";
import { decodeCursor } from "../../src/staff/opaque-id";
import {
  config,
  execute,
  now,
  RestrictedMetrics,
  readPage,
  StaffDatabase,
} from "./metrics-fixtures";

const opaqueId = /^[a-f0-9]{16}$/;

it.effect(
  "only the restricted login is accepted, with no raw table access",
  () =>
    Effect.gen(function* () {
      const db = yield* RestrictedMetrics;
      const owner = yield* DatabaseConfig;
      expect(
        yield* Effect.scoped(makeMetrics({ ...config, database: owner.url }))
      ).toBeUndefined();
      for (const query of [
        "select user_id from public.member",
        "select private_to from ledger.sources",
        "select key from staff_metrics.workspace_label",
        "delete from public.organization",
      ]) {
        const denied = yield* Effect.flip(
          Effect.tryPromise(() => db.$client.query(query))
        );
        expect(denied.cause).toMatchObject({ code: "42501" });
      }
      yield* execute(
        sql.raw(
          `grant select (user_id) on public.member to ${STAFF_METRICS_ROLE}`
        )
      );
      expect(yield* verifyMetricsRole(db)).toBe(false);
      yield* execute(metricsBootstrap());
      expect(yield* verifyMetricsRole(db)).toBe(true);
      const denied = yield* Effect.flip(
        Effect.tryPromise(() =>
          db.$client.query("select user_id from public.member")
        )
      );
      expect(denied.cause).toMatchObject({ code: "42501" });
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
