import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Option, Schedule } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { FireId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { hashedId } from "../../src/store/event-version";
import {
  deadLetter,
  requeueDead,
  stuckOrgs,
} from "../../src/sweeper/sweep-repository";
import {
  claimFires,
  markSending,
} from "../../src/triggers/store/fires-repository";
import {
  retryRun,
  runRow,
  runRows,
} from "../../src/triggers/store/runs-repository";
import {
  changeTrigger,
  ownedTriggers,
} from "../../src/triggers/store/trigger-repository";
import { execute, rows } from "../support/test-store";
import {
  arm,
  match,
  OWNER_USER,
  shipped,
  triggerLayer,
} from "./trigger-support";

const owner = personOf(OWNER_USER);
const now = new Date("2026-12-08T00:00:00Z");
const lease = {
  now,
  token: "compatibility-worker",
  until: new Date("2026-12-08T00:05:00Z"),
  maxAttempts: 3,
};

it.live(triggerLayer)("fire queue compatibility", (test) => {
  test.effect("a rollback worker leaves activation jobs untouched", () =>
    Effect.gen(function* () {
      const org = "org_fires_compat";
      const db = yield* LedgerDatabase;
      yield* arm(org);
      yield* shipped(org);
      expect(yield* match(org)).toBe(1);
      const [trigger] = yield* ownedTriggers(db, org, owner);
      expect(trigger?.lastRunAt).toBeDefined();
      const id = yield* Option.fromNullable(trigger?.id);
      const eventFire = FireId.make(hashedId("fir", org, "event"));
      const failedFire = FireId.make(hashedId("fir", org, "failed"));
      yield* execute(sql`
        insert into ledger.fires
          (org_id, id, trigger_id, work_id, cause, destination, event_id, per_event,
           state, outcome, reason, attempts, created_at, lease_until)
        values
          (${org}, 'fir_eval', ${id}, 'event1', 'messages.reply', 'semantic_evaluation',
           'event1', true, 'pending', null, null, 0, '2099-01-01', null),
          (${org}, ${eventFire}, ${id}, 'event1', 'messages.reply', 'me',
           'event1', true, 'leased', 'unknown', null, 1, '2000-01-01', '2000-01-01'),
          (${org}, 'fir_exhausted', ${id}, 'event2', 'messages.reply', 'me',
           'event2', true, 'leased', null, null, 3, '2000-01-01', '2000-01-01'),
          (${org}, ${failedFire}, ${id}, 'event3', 'messages.reply', 'me',
           'event3', true, 'failed', null, 'attempts', 3, '2000-01-01', null),
          (${org}, 'fir_stuck', ${id}, 'event4', 'messages.reply', 'me',
           'event4', true, 'leased', null, null, 1, '2000-01-01', '2000-01-01'),
          (${org}, 'fir_broadcast', ${id}, 'event5', 'messages.reply', 'CBROADCAST',
           'event5', true, 'leased', null, null, 1, '2000-01-01', '2000-01-01'),
          (${org}, 'fir_broadcast_crashed', ${id}, 'event6', 'messages.reply', 'CBROADCAST',
           'event6', true, 'leased', 'unknown', null, 1, '2000-01-01', '2000-01-01')
      `);
      const activationRows = rows<{ destination: string }>(
        sql`select * from ledger.fires where org_id = ${org} and per_event order by id`
      );
      const before = yield* activationRows;
      const claimed = yield* Effect.promise(() => claimFires(db, 25, lease));
      expect(claimed).toHaveLength(1);
      expect(claimed[0]?.triggerId).toBe(id);
      expect(
        yield* Effect.promise(() => deadLetter(db, "fires", now, 3))
      ).toEqual([]);
      expect(
        yield* Effect.promise(() => stuckOrgs(db, "fires", now, 50, now, 3))
      ).not.toContain(org);
      expect(
        yield* Effect.promise(() => requeueDead(db, "fires", org, 3))
      ).toBe(0);
      expect(yield* runRows(db, org, owner)).toHaveLength(1);
      expect(yield* runRow(db, org, owner, eventFire)).toEqual([]);
      expect(yield* retryRun(db, org, owner, failedFire)).toBe(false);
      const [after] = yield* ownedTriggers(db, org, owner);
      expect(after?.lastRunAt).toEqual(trigger?.lastRunAt);
      expect(yield* activationRows).toEqual(before);
      const broadcast = yield* Effect.promise(() =>
        claimFires(db, 25, lease, "event")
      );
      expect(broadcast.map(({ id, attempts }) => ({ id, attempts }))).toEqual([
        { id: "fir_broadcast", attempts: 2 },
      ]);
      const afterBroadcast = yield* activationRows;
      expect(afterBroadcast).toContainEqual(
        expect.objectContaining({
          id: "fir_broadcast_crashed",
          state: "done",
          outcome: "unknown",
          reason: "interrupted",
        })
      );
      expect(afterBroadcast.filter((row) => row.destination === "me")).toEqual(
        before.filter((row) => row.destination === "me")
      );
      const ownerDms = yield* Effect.promise(() =>
        claimFires(db, 25, { ...lease, token: "slack-dm-worker" }, "slackOwner")
      );
      expect(ownerDms.map(({ id, attempts }) => ({ id, attempts }))).toEqual([
        { id: "fir_stuck", attempts: 2 },
      ]);
      const afterOwner = yield* activationRows;
      expect(afterOwner).toContainEqual(
        expect.objectContaining({
          id: eventFire,
          state: "done",
          outcome: "unknown",
          reason: "interrupted",
        })
      );
      expect(afterOwner).toContainEqual(
        expect.objectContaining({
          id: "fir_exhausted",
          state: "failed",
          reason: "attempts",
        })
      );
      expect(afterOwner.filter((row) => row.destination !== "me")).toEqual(
        afterBroadcast.filter((row) => row.destination !== "me")
      );
    })
  );

  test.effect(
    "an old worker can delete a trigger while the send fence waits",
    () =>
      Effect.gen(function* () {
        const org = "org_fire_delete_overlap";
        const db = yield* LedgerDatabase;
        yield* arm(org);
        yield* shipped(org);
        yield* match(org);
        const [fire] = yield* Effect.promise(() => claimFires(db, 25, lease));
        const [trigger] = yield* ownedTriggers(db, org, owner);
        const claimed = yield* Option.fromNullable(fire);
        const snapshot = yield* Option.fromNullable(trigger);
        const { sending } = yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx.execute(
              sql`delete from ledger.fires where org_id = ${org} and trigger_id = ${snapshot.id}`
            );
            const sending = markSending(db, claimed, lease.token, snapshot);
            await Effect.runPromise(
              Effect.tryPromise(async () => {
                const { rows: waiting } = await tx.execute(sql`
                select 1 from pg_stat_activity
                where pg_backend_pid() = any(pg_blocking_pids(pid))
              `);
                if (waiting.length === 0) {
                  throw new Error("send fence did not wait for the old worker");
                }
              }).pipe(
                Effect.retry(
                  Schedule.spaced("10 millis").pipe(
                    Schedule.intersect(Schedule.recurs(100))
                  )
                )
              )
            );
            await tx.execute(
              sql`select id from ledger.triggers where org_id = ${org} and id = ${snapshot.id} for update nowait`
            );
            await tx.execute(
              sql`delete from ledger.triggers where org_id = ${org} and id = ${snapshot.id}`
            );
            return { sending };
          })
        );
        expect(yield* Effect.promise(() => sending)).toBe(false);
      })
  );

  test.effect(
    "a trigger edit between claim and the send fence invalidates the snapshot",
    () =>
      Effect.gen(function* () {
        const org = "org_fire_send_fence";
        const db = yield* LedgerDatabase;
        yield* arm(org);
        yield* shipped(org);
        expect(yield* match(org)).toBe(1);
        const [fire] = yield* Effect.promise(() => claimFires(db, 25, lease));
        const [trigger] = yield* ownedTriggers(db, org, owner);
        const claimed = yield* Option.fromNullable(fire);
        const snapshot = yield* Option.fromNullable(trigger);
        yield* changeTrigger(db, org, snapshot.id, {
          enabled: true,
          now,
          draft: {
            ...snapshot.draft,
            condition: "Only after the production swap completed.",
          },
        });
        expect(
          yield* Effect.promise(() =>
            markSending(db, claimed, lease.token, snapshot)
          )
        ).toBe(false);
        expect(
          yield* rows(
            sql`select outcome from ledger.fires where org_id = ${org}`
          )
        ).toEqual([{ outcome: null }]);
      })
  );
});
