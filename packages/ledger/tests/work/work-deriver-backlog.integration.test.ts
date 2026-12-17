import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either } from "effect";
import { OrganizationId } from "../../src/schema/ids";
import { WorkDeriver } from "../../src/work/work-deriver";
import { atNextSeq, execute, rows, seedSource } from "../support/test-store";
import { derive, idOf, partOf, pr, workLayer } from "./work-support";

const SOURCE = "src_work_backlog";
const ANCHORS = 8200;
const LINKED_ANCHORS = 4946;
const COMMITS_PER_LINK = 2;
const MEMBERS = ANCHORS + LINKED_ANCHORS * COMMITS_PER_LINK;
const commit = (n: number, slot: number) =>
  `github:acme/app/commit/${(n * COMMITS_PER_LINK + slot).toString(16)}`;

const seedBacklog = (org: string, linkedAnchors: number) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* execute(sql`insert into ledger.events
      (org_id, id, logical_id, version_hash, source_id, key_scope, type,
        subject, occurred_at, received_at, time_source, body)
      select ${org}, 'evt_backlog_' || n, 'backlog_' || n, ''::bytea, ${SOURCE},
        'test', 'github.pull_request.opened', 'github:acme/app/pull/' || n,
        now(), now(), 'received', ''::bytea
      from generate_series(1, ${ANCHORS}) n`);
    return yield* atNextSeq(org, (floor) => [
      sql`insert into ledger.current_versions (org_id, logical_id, event_id, seq)
        select org_id, logical_id, id, seq from ledger.events where org_id = ${org}`,
      sql`insert into ledger.edges (org_id, key, from_ref, to_ref, rel,
          rel_class, tier, origin, basis, seq)
        select ${org}, int4send(n * ${COMMITS_PER_LINK} + slot),
          'github:acme/app/commit/' || to_hex(n * ${COMMITS_PER_LINK} + slot),
          'github:acme/app/pull/' || n, 'implements', 'cluster', 'extracted',
          'log', 'test', ${floor}
        from generate_series(1, ${linkedAnchors}) n
        cross join generate_series(1, ${COMMITS_PER_LINK}) slot`,
      sql`analyze ledger.events, ledger.current_versions, ledger.edges`,
    ]);
  });

const projection = (org: string) =>
  rows<{
    distinct_work_seqs: number;
    items: number;
    members: number;
    opened: number;
    opened_current: number;
    seq: string;
    versions_logged: number;
  }>(sql`
  select seq,
    (select count(*)::int from ledger.work_items where org_id = ${org}) as items,
    (select count(*)::int from ledger.work_members where org_id = ${org}) as members,
    (select count(distinct seq)::int from (
      select seq from ledger.work_items where org_id = ${org}
      union all select seq from ledger.work_members where org_id = ${org}
    ) work_seqs) as distinct_work_seqs,
    (select count(*)::int from ledger.events where org_id = ${org} and type = 'avazal.work.opened') as opened,
    (select count(*)::int from ledger.events e join ledger.current_versions v
      on v.org_id = e.org_id and v.event_id = e.id and v.until_seq is null
      where e.org_id = ${org} and e.type = 'avazal.work.opened') as opened_current,
    (select count(*)::int from ledger.version_log where org_id = ${org}) as versions_logged
  from ledger.watermarks where org_id = ${org}
`);

it.live(workLayer, 120_000)("work derivation backlog", (test) => {
  test.effect("commits and replays 18,092 new work members", () =>
    Effect.gen(function* () {
      const org = "org_work_deriver_backlog";
      const floor = yield* seedBacklog(org, LINKED_ANCHORS);
      const cursor = yield* derive(org, 0);
      expect(cursor).toBe(floor);
      expect(cursor).toBeGreaterThan(0);

      const [committed] = yield* projection(org);
      expect(committed).toMatchObject({
        distinct_work_seqs: 1,
        items: ANCHORS,
        members: MEMBERS,
        opened: ANCHORS,
        opened_current: ANCHORS,
        versions_logged: ANCHORS,
      });
      const watermark = Number(committed?.seq);
      expect(watermark).toBeGreaterThan(cursor);

      const members = yield* partOf(org);
      expect(members.size).toBe(MEMBERS);
      for (let n = 1; n <= ANCHORS; n += 1) {
        const anchor = idOf(org, pr(n));
        expect(members.get(pr(n))).toBe(anchor);
        for (
          let slot = 1;
          n <= LINKED_ANCHORS && slot <= COMMITS_PER_LINK;
          slot += 1
        ) {
          expect(members.get(commit(n, slot))).toBe(anchor);
        }
      }

      expect(yield* derive(org, cursor)).toBe(watermark);
      expect(yield* derive(org, 0)).toBe(watermark);
      expect(yield* projection(org)).toEqual([committed]);
    })
  );

  test.effect(
    "rolls back a large projection when lifecycle versioning fails",
    () =>
      Effect.gen(function* () {
        const org = "org_work_deriver_backlog_rollback";
        const floor = yield* seedBacklog(org, 0);
        const [before] = yield* projection(org);
        const deriver = yield* WorkDeriver;

        yield* execute(sql`create function ledger.reject_later_version_batch()
          returns trigger language plpgsql as $$
          begin
            if exists (
              select 1 from ledger.version_log v
              where v.org_id in (select org_id from inserted)
                and not exists (
                  select 1 from inserted i where i.org_id = v.org_id and i.seq = v.seq
                )
            ) then
              raise exception 'forced failure after a lifecycle version batch';
            end if;
            return null;
          end;
          $$`);
        yield* execute(sql`create trigger reject_later_version_batch
          after insert on ledger.version_log
          referencing new table as inserted
          for each statement execute function ledger.reject_later_version_batch()`);
        const failed = yield* deriver
          .derive(OrganizationId.make(org), 0)
          .pipe(
            Effect.either,
            Effect.ensuring(
              execute(
                sql`drop trigger reject_later_version_batch on ledger.version_log`
              )
            )
          );
        expect(Either.isLeft(failed)).toBe(true);
        expect(yield* projection(org)).toEqual([before]);

        expect(yield* derive(org, 0)).toBe(floor);
        const [committed] = yield* projection(org);
        expect(committed).toMatchObject({
          distinct_work_seqs: 1,
          items: ANCHORS,
          members: ANCHORS,
          opened: ANCHORS,
          opened_current: ANCHORS,
          versions_logged: ANCHORS,
        });
        expect(yield* derive(org, floor)).toBe(Number(committed?.seq));
      })
  );
});
