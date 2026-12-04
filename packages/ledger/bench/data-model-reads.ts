import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { timelineStatement } from "../src/postgres/timeline";
import { rolledBack } from "./data-model-rollback";
import {
  identityAsOf,
  workReadSql,
  workTimelineSql,
} from "./data-model-work-read";
import type { makeFixtures } from "./fixtures";
import { benchmark, measureSql } from "./measure";

type Fixture = ReturnType<typeof makeFixtures>;
interface TimelineRow {
  readonly groupId: string;
  readonly isWork: boolean;
  readonly lastAt: Date;
}

const week = 7 * 24 * 3_600_000;

const remap = (
  sql: PgClient.PgClient,
  org: string,
  person: string,
  work: string,
  asOf: string
) =>
  Effect.gen(function* () {
    yield* sql`UPDATE ledger_dm.work_members SET until_seq = nextval('ledger_dm.seq')
      WHERE org_id = ${org} AND work_id = ${work} AND until_seq IS NULL`;
    yield* sql`INSERT INTO ledger_dm.work_members (org_id, subject, work_id, kind, seq)
      SELECT org_id, subject, 'wrk_remapped', kind, nextval('ledger_dm.seq') FROM ledger_dm.work_members
      WHERE org_id = ${org} AND work_id = ${work} AND until_seq > ${asOf}::bigint`;
    yield* sql`INSERT INTO ledger_dm.identity_log
      (org_id, actor, person_id, op, tier, confidence, method, linker_version, decided_by)
      SELECT org_id, actor, 'per_remapped', 'assert', 'confirmed', 1, 'admin', 'none', 'bench'
      FROM ledger_dm.identities WHERE org_id = ${org} AND person_id = ${person} AND applied LIMIT 1`;
    const [{ live }] = yield* sql<{
      live: string;
    }>`SELECT last_value::text AS live FROM ledger_dm.seq`;
    return live;
  });

export const readsWorkload = (
  sql: PgClient.PgClient,
  fixture: Fixture,
  runs: number
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const person = fixture.people[0].personId;
    const measure = measureSql(sql, runs);
    yield* sql`SELECT setval('ledger_dm.seq', greatest(
      (SELECT last_value FROM ledger_dm.seq), (SELECT max(seq) FROM ledger.events)))`;
    const [{ asOf }] = yield* sql<{
      asOf: string;
    }>`SELECT last_value::text AS "asOf" FROM ledger_dm.seq`;
    const roots = yield* sql<{ id: string; anchor: string; members: number }>`
      SELECT w.id, w.anchor, count(m.*)::int AS members FROM ledger_dm.work_items w
      JOIN ledger_dm.work_members m ON m.org_id = w.org_id AND m.work_id = w.id AND m.until_seq IS NULL
      WHERE w.org_id = ${org} AND w.state <> 'merged'
      GROUP BY w.id, w.anchor ORDER BY md5(w.anchor) LIMIT 50`;
    const chainRoots = fixture.chains
      .filter((chain) => chain.orgId === org)
      .map((chain) => chain.prSubject);
    const work = yield* benchmark("work-read-sampled", runs, (i) =>
      sql.unsafe(workReadSql, [org, roots[i % roots.length].anchor])
    );
    const merge = yield* benchmark("work-merge-remap", runs, (i) =>
      rolledBack(
        sql,
        org,
        remap(sql, org, person, roots[i % roots.length].id, asOf)
      )
    );
    const workChain = yield* measure({
      name: "work-read-fixture-chain",
      sql: workReadSql,
      params: [org, chainRoots[0]],
    });
    const windows = {
      today: [fixture.todayStart, fixture.asOf],
      week: [
        new Date(Date.parse(fixture.asOf) - week).toISOString(),
        fixture.asOf,
      ],
    } as const;
    const pages = (params: readonly string[]) =>
      Effect.gen(function* () {
        const first = yield* sql.unsafe<TimelineRow>(workTimelineSql(false), [
          ...params,
        ]);
        const last = first[24];
        const paged = last
          ? [...params, last.lastAt.toISOString(), last.groupId]
          : [...params];
        const second = last
          ? yield* sql.unsafe<TimelineRow>(workTimelineSql(true), paged)
          : [];
        return { first, second, paged };
      });
    const timelines = yield* Effect.forEach(
      Object.entries(windows),
      ([name, [from, to]]) =>
        Effect.gen(function* () {
          const params = [org, person, from, to, asOf];
          const { first, second, paged } = yield* pages(params);
          const seen = new Set(first.slice(0, 25).map((row) => row.groupId));
          return {
            window: name,
            groups: [first.length, second.length],
            workGroups: [...first, ...second].filter((row) => row.isWork)
              .length,
            duplicatedAcrossPages: second.filter((row) => seen.has(row.groupId))
              .length,
            page1: yield* measure({
              name: `work-timeline-${name}`,
              sql: workTimelineSql(false),
              params,
            }),
            page2: yield* measure({
              name: `work-timeline-${name}-page-2`,
              sql: workTimelineSql(true),
              params: paged,
            }),
          };
        })
    );
    const snapshot = yield* Effect.gen(function* () {
      const [from, to] = windows.week;
      const { second, paged } = yield* pages([org, person, from, to, asOf]);
      const target = second.find((row) => row.isWork);
      if (!target) {
        return { checked: false };
      }
      const after = yield* rolledBack(
        sql,
        org,
        Effect.gen(function* () {
          const live = yield* remap(sql, org, person, target.groupId, asOf);
          const pinned = yield* sql.unsafe<TimelineRow>(
            workTimelineSql(true),
            paged
          );
          const current = yield* sql.unsafe<TimelineRow>(
            workTimelineSql(true),
            paged.with(4, live)
          );
          return { pinned, current };
        })
      );
      const same = (rows: readonly TimelineRow[]) =>
        JSON.stringify(rows) === JSON.stringify(second);
      return {
        checked: true,
        remappedWork: target.groupId,
        pinnedPageUnchanged: same(after.pinned),
        livePageChanged: !same(after.current),
      };
    });
    const [subjectSql, subjectParams] = timelineStatement(sql, org, {
      person,
      from: fixture.todayStart,
      to: fixture.asOf,
    }).compile();
    const swap = (table: string) =>
      subjectSql
        .replace("FROM ledger.identities i", `FROM ${table} i`)
        .replace("WHERE i.org_id =", "WHERE i.applied AND i.org_id =");
    const n = subjectParams.length;
    const identity = [
      yield* measure({
        name: "identity-hard-map",
        sql: subjectSql,
        params: subjectParams,
      }),
      yield* measure({
        name: "identity-projection",
        sql: swap("ledger_dm.identities"),
        params: subjectParams,
      }),
      yield* measure({
        name: "identity-log-as-of",
        sql: swap(identityAsOf(`$${n + 1}`, `$${n + 2}`)),
        params: [...subjectParams, org, asOf],
      }),
      yield* measure({
        name: "identity-suggestions",
        sql: `SELECT actor, person_id, confidence FROM ledger_dm.identities
          WHERE org_id = $1 AND NOT applied ORDER BY confidence DESC LIMIT 50`,
        params: [org],
      }),
    ];
    return {
      asOf,
      roots: {
        count: roots.length,
        members: roots.map((root) => root.members),
      },
      work: [work, workChain, merge],
      timelines,
      snapshot,
      identity,
    };
  });
