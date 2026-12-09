import { expect } from "bun:test";
import { DatabasePool } from "@avazal/db/client";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { decodeCursor } from "../../src/staff/opaque-id";
import {
  config,
  execute,
  now,
  readPage,
  StaffDatabase,
} from "./metrics-fixtures";

const opaqueId = /^[a-f0-9]{16}$/;
const privateFields = /synthetic-|private label|sort_key/;

it.effect("the fixed queries return only ordered, opaque aggregate pages", () =>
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
    expect(JSON.stringify(first)).not.toMatch(privateFields);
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

it.effect("staff metrics read within a read-only transaction", () =>
  Effect.gen(function* () {
    yield* execute(sql`
      insert into public.organization (id, name, slug, created_at)
      values ('synthetic-org', 'private label', 'synthetic-org', now());
      alter table public.organization rename to test_organizations;
      create view public.organization as
        select * from public.test_organizations
        where current_setting('transaction_read_only') = 'on'
    `);
    expect((yield* readPage()).overview.workspaces).toBe(1);
    const pool = yield* DatabasePool;
    const { rows } = yield* Effect.promise(() =>
      pool.query("select count(*)::int as workspaces from public.organization")
    );
    expect(rows).toEqual([{ workspaces: 0 }]);
  }).pipe(Effect.provide(StaffDatabase))
);
