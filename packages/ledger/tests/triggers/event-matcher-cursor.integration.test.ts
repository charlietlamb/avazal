import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Deferred, Effect, Fiber, Layer, Option } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { OrganizationId, TriggerId } from "../../src/schema/ids";
import { hashedId } from "../../src/store/event-version";
import { readWatermark, seqWrite } from "../../src/store/watermark";
import { EVALUATE_DESTINATION } from "../../src/triggers/destinations";
import {
  commitEventMatches,
  eventTriggerCursor,
} from "../../src/triggers/store/event-trigger-cursor";
import { matchedSeq } from "../../src/triggers/store/fires-repository";
import { TriggerMatcherLive } from "../../src/triggers/store/trigger-matcher-live";
import {
  changeTrigger,
  triggerById,
} from "../../src/triggers/store/trigger-repository";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { atNextSeq, execute, rows } from "../support/test-store";
import {
  deployed,
  deployLayer,
  pull,
  settle,
  shaOf,
} from "../work/deploy-support";
import { idOf } from "../work/work-support";
import { arm, match, merge, shipped } from "./trigger-support";

const condition = { note: { condition: "Was the customer issue shipped?" } };

const matcherLayer = (enabled: boolean) =>
  TriggerMatcherLive.pipe(
    Layer.provide(
      Layer.setConfigProvider(
        ConfigProvider.fromMap(
          new Map([["LEDGER_EVENT_TRIGGERS", String(enabled)]])
        )
      )
    )
  );

const eventLayer = matcherLayer(true).pipe(Layer.provideMerge(deployLayer));

const persistedFires = (org: string) =>
  rows<{
    event_id: string;
    work_id: string;
    chain_work_id: string | null;
    destination: string;
    revision: string;
    per_event: boolean;
  }>(
    sql`select event_id, work_id, chain_work_id, destination, revision, per_event from ledger.fires
      where org_id = ${org} order by event_id`
  );

it.live(eventLayer)("event trigger cursor", (test) => {
  test.effect(
    "catches up across legacy progress and competing event matchers",
    () =>
      Effect.gen(function* () {
        const org = "org_event_cursor_catchup";
        yield* arm(org, condition);
        yield* arm(org, { n: 2 });
        const github = yield* shipped(org);
        yield* github("deployment_status", deployed(8, shaOf(1), "success"));
        yield* settle(org);

        const db = yield* LedgerDatabase;
        const upTo = yield* readWatermark(db, org);
        expect(
          yield* match(org).pipe(Effect.provide(matcherLayer(false)))
        ).toBe(1);
        expect(yield* Effect.promise(() => matchedSeq(db, org))).toBe(upTo);
        expect(yield* eventTriggerCursor(db, org)).toEqual(
          Option.some({ seq: 0, epoch: 2 })
        );

        const counts = yield* Effect.all([match(org), match(org)], {
          concurrency: 2,
        });
        expect(counts.toSorted()).toEqual([0, 2]);
        expect(yield* eventTriggerCursor(db, org)).toEqual(
          Option.some({ seq: upTo, epoch: 2 })
        );
        const fired = (yield* persistedFires(org)).filter(
          ({ per_event }) => per_event
        );
        expect(new Set(fired.map(({ event_id }) => event_id)).size).toBe(2);
        expect(fired.map(({ destination }) => destination)).toEqual([
          EVALUATE_DESTINATION,
          EVALUATE_DESTINATION,
        ]);
        expect(fired.every(({ revision }) => revision.length === 64)).toBe(
          true
        );
        expect(
          fired.map(({ work_id, event_id }) => work_id === event_id)
        ).toEqual([true, true]);
        expect(fired.map(({ chain_work_id }) => chain_work_id)).toEqual([
          idOf(org, pull(1)),
          idOf(org, pull(1)),
        ]);
        expect(yield* match(org)).toBe(0);
      })
  );

  test.effect(
    "rolls back queued fires and cursor when a later fire insert fails",
    () =>
      Effect.gen(function* () {
        const org = "org_event_cursor_write_failure";
        yield* arm(org, condition);
        const github = yield* shipped(org);
        yield* github("deployment_status", deployed(8, shaOf(1), "success"));
        yield* settle(org);
        const db = yield* LedgerDatabase;
        const before = yield* eventTriggerCursor(db, org);
        yield* execute(sql`create function ledger.reject_second_match() returns trigger
          language plpgsql as $$
          begin
            if new.org_id = 'org_event_cursor_write_failure' and new.per_event and exists (
              select 1 from ledger.fires where org_id = new.org_id and per_event
            ) then
              raise exception 'injected fire write failure';
            end if;
            return new;
          end;
          $$`);
        yield* execute(sql`create trigger reject_second_match before insert on ledger.fires
          for each row execute function ledger.reject_second_match()`);
        const service = yield* TriggerMatcher;
        const result = yield* service
          .match(OrganizationId.make(org))
          .pipe(
            Effect.either,
            Effect.ensuring(
              execute(sql`drop trigger reject_second_match on ledger.fires`)
            )
          );
        expect(result._tag).toBe("Left");
        expect(yield* eventTriggerCursor(db, org)).toEqual(before);
        expect(yield* persistedFires(org)).toEqual([]);
        expect(yield* match(org)).toBe(2);
      })
  );

  test.effect("rejects an older in-flight snapshot after a rule arms", () =>
    Effect.gen(function* () {
      const org = "org_event_cursor_arm_epoch";
      yield* arm(org, condition);
      yield* shipped(org);
      const db = yield* LedgerDatabase;
      const snapshot = Option.getOrThrow(yield* eventTriggerCursor(db, org));
      const upTo = yield* readWatermark(db, org);
      yield* arm(org, { ...condition, n: 2 });

      const stale = yield* commitEventMatches(db, org, snapshot, upTo, () =>
        Promise.reject(new Error("a superseded snapshot cannot write"))
      );
      expect(stale).toEqual(Option.none());
      expect(yield* eventTriggerCursor(db, org)).toEqual(
        Option.some({
          seq: snapshot.seq,
          epoch: snapshot.epoch + 1,
        })
      );
      expect(yield* match(org)).toBe(1);
      expect(yield* persistedFires(org)).toHaveLength(1);
    })
  );

  test.effect(
    "arms at the committed watermark even when a visibility write is in flight",
    () =>
      Effect.gen(function* () {
        const org = "org_event_cursor_watermark_race";
        const db = yield* LedgerDatabase;
        const writing = yield* Deferred.make<number>();
        const finish = yield* Deferred.make<void>();
        const write = yield* Effect.fork(
          Effect.promise(() =>
            seqWrite(db, org, async (tx) => {
              const { rows } = await tx.execute(
                sql`select pg_backend_pid() as pid`
              );
              await Effect.runPromise(
                Deferred.succeed(writing, Number(rows[0]?.pid))
              );
              await Effect.runPromise(Deferred.await(finish));
              return { seq: 42, result: undefined };
            })
          )
        );
        const pid = yield* Deferred.await(writing);
        const arming = yield* Effect.fork(arm(org, condition));
        const blocked = yield* rows<{ waiting: boolean }>(
          sql`select exists (
          select 1 from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))
        ) as waiting`
        ).pipe(
          Effect.map(([row]) => row?.waiting === true),
          Effect.delay("10 millis"),
          Effect.repeat({
            until: (waiting) => waiting,
            times: 100,
          }),
          Effect.ensuring(Deferred.succeed(finish, undefined))
        );
        expect(blocked).toBe(true);
        yield* Fiber.join(write);
        yield* Fiber.join(arming);
        expect(
          yield* rows(
            sql`select event_armed_seq::int as seq from ledger.triggers where org_id = ${org}`
          )
        ).toEqual([{ seq: 42 }]);
      })
  );

  test.effect(
    "the database fences both lanes on rearm despite skewed timestamps",
    () =>
      Effect.gen(function* () {
        const org = "org_event_cursor_lane_switch";
        yield* arm(org, { when: { deployments: { _tag: "Any" } } });
        const github = yield* shipped(org);
        const legacyMatch = match(org).pipe(
          Effect.provide(matcherLayer(false))
        );
        expect(yield* legacyMatch).toBe(1);

        const db = yield* LedgerDatabase;
        const id = TriggerId.make(hashedId("trg", org, 1));
        const { draft } = Option.getOrThrow(yield* triggerById(db, org, id));
        yield* changeTrigger(db, org, id, {
          enabled: false,
          now: new Date("2026-11-02T00:00:00Z"),
        });
        yield* changeTrigger(db, org, id, {
          enabled: true,
          draft: { ...draft, ...condition.note },
          now: new Date("2026-11-02T00:00:00Z"),
        });
        expect(yield* match(org)).toBe(0);

        yield* github("deployment_status", deployed(8, shaOf(1), "success"));
        yield* settle(org);
        expect(yield* match(org)).toBe(1);
        yield* github(
          "deployment_status",
          deployed(9, shaOf(1), "success", "Preview")
        );
        yield* settle(org);
        yield* changeTrigger(db, org, id, {
          enabled: false,
          now: new Date("2026-11-02T00:00:00Z"),
        });
        yield* changeTrigger(db, org, id, {
          enabled: true,
          draft,
          now: new Date("2026-11-02T00:00:00Z"),
        });
        expect(yield* legacyMatch).toBe(0);
        yield* github(
          "deployment_status",
          deployed(10, shaOf(1), "success", "Preview")
        );
        yield* settle(org);
        expect(yield* legacyMatch).toBe(1);
        expect(yield* persistedFires(org)).toHaveLength(3);
      })
  );

  test.effect("does not queue an ambiguous conditional chain candidate", () =>
    Effect.gen(function* () {
      const org = "org_event_cursor_ambiguous_chain";
      yield* arm(org, {
        ...condition,
        when: { chain: undefined },
      });
      yield* shipped(org);
      yield* atNextSeq(org, (seq) => [
        sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq)
        select e.org_id, e.subject, ${idOf(org, pull(2))}, 'touches', ${seq}
        from ledger.events e where e.org_id = ${org} and e.type = 'github.deployment.success'`,
      ]);
      expect(yield* match(org)).toBe(0);
      expect(yield* persistedFires(org)).toEqual([]);
    })
  );

  test.effect(
    "does not match a pre-arm event that attaches to a chain later",
    () =>
      Effect.gen(function* () {
        const org = "org_event_cursor_late_prearm";
        const github = yield* merge(org);
        yield* github("deployment_status", deployed(7, shaOf(1), "success"));
        yield* arm(org, condition);
        yield* settle(org);
        expect(yield* match(org)).toBe(0);
        yield* github("deployment_status", deployed(8, shaOf(1), "success"));
        yield* settle(org);
        expect(yield* match(org)).toBe(1);
      })
  );
});
