import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import {
  Clock,
  DateTime,
  Effect,
  Exit,
  Runtime,
  TestClock,
  TestContext,
} from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import type { InboxStore } from "../../src/inbox/inbox-store";
import type { InboxMarkInput } from "../../src/schema/inbox-mark";
import { readWatermark } from "../../src/store/watermark";
import { execute, rows } from "../support/test-store";
import { message } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  DAN,
  group,
  inbox,
  inboxLayer,
  join,
  label,
  MAYA,
  personOf,
  post,
} from "./inbox-support";

const mark = (org: string, actor: string, input: InboxMarkInput) =>
  inbox(org, actor, (store) => store.mark(input));

const stages = (org: string, actor: string) =>
  Effect.all({
    needsYou: group(org, actor, "needsYou"),
    done: group(org, actor, "done"),
  }).pipe(
    Effect.map(({ needsYou, done }) => ({
      needsYou: needsYou.map((item) => item.ask),
      done: done.map((item) => item.ask),
    }))
  );

const opened = (org: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* join(org, DAN);
    const event = yield* post(org, message(1));
    yield* ask(org, { id: askId(1), root: message(1), event });
    yield* ask(org, { id: askId(2), root: message(1), event, addressee: DAN });
  });

it.live(inboxLayer)("inbox marks", (test) => {
  test.effect("done moves an item to Done until a bump brings it back", () =>
    Effect.gen(function* () {
      const org = "org_marks_done";
      yield* opened(org);
      yield* Effect.orDie(mark(org, CHARLIE, { ask: askId(1), mark: "done" }));
      expect(yield* stages(org, CHARLIE)).toEqual({
        needsYou: [],
        done: [askId(1)],
      });
      expect(yield* stages(org, DAN)).toEqual({
        needsYou: [askId(2)],
        done: [],
      });
      const bump = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event: bump });
      expect((yield* stages(org, CHARLIE)).needsYou).toEqual([askId(1)]);
    })
  );

  test.effect(
    "Undo survives a late-ingested older answer until a new answer arrives",
    () =>
      Effect.gen(function* () {
        const org = "org_marks_keep_late";
        const id = askId(1);
        const root = message(1);
        const now = Date.now();
        const at = (minutes: number) =>
          new Date(now + minutes * 60_000).toISOString();
        yield* join(org, CHARLIE);
        const request = yield* post(org, root, undefined, { at: at(-25) });
        yield* ask(org, { id, root, event: request });
        const withdrawal = yield* post(org, message(2), MAYA, { at: at(-15) });
        yield* label(org, withdrawal, "withdraws", 0.9, id);
        const [cleared] = yield* group(org, CHARLIE, "done");
        const cause = cleared?.cause;
        if (cause?._tag !== "resolved" || cause.by !== "withdrawn") {
          throw new Error("Expected the withdrawal to clear the ask");
        }
        yield* Effect.orDie(
          mark(org, CHARLIE, {
            ask: id,
            mark: "kept",
            keptSeq: cause.event.seq,
          })
        );
        const older = yield* post(org, root, DAN, { at: at(-20) });
        yield* label(org, older, "answers", 0.9, id);
        expect(yield* stages(org, CHARLIE)).toEqual({
          needsYou: [id],
          done: [],
        });

        yield* label(org, withdrawal, "withdraws", 0.1, id, "01");
        expect(yield* stages(org, CHARLIE)).toEqual({
          needsYou: [id],
          done: [],
        });

        yield* execute(sql`
          insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at)
          select org_id, 'message', substring(logical_id from length(source_id) + 2), 1, source_id, now()
          from ledger.events where org_id = ${org} and id = ${withdrawal}
        `);
        expect(yield* stages(org, CHARLIE)).toEqual({
          needsYou: [id],
          done: [],
        });

        const later = yield* post(org, root, DAN, { at: at(-5) });
        yield* label(org, later, "answers", 0.9, id);
        const [done] = yield* group(org, CHARLIE, "done");
        expect(done?.cause).toMatchObject({
          _tag: "resolved",
          by: "teammate",
          event: { id: later },
        });
      })
  );

  test.effect(
    "manual Done wins over an in-flight Undo of a judged answer",
    () =>
      Effect.gen(function* () {
        const org = "org_marks_keep_race";
        const ask = askId(1);
        const person = personOf(CHARLIE);
        yield* opened(org);
        const answer = yield* post(org, message(1), DAN);
        yield* label(org, answer, "answers", 0.9, ask);
        const [done] = yield* group(org, CHARLIE, "done");
        const cause = done?.cause;
        if (cause?._tag !== "resolved" || cause.by !== "teammate") {
          throw new Error("Expected a judged answer to clear the ask");
        }

        const db = yield* LedgerDatabase;
        const doneSeq = yield* readWatermark(db, org);
        const run = Runtime.runPromise(yield* Effect.runtime<InboxStore>());
        const { undo } = yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx.execute(sql`
              insert into ledger.inbox_marks (org_id, person_id, ask_id, done_seq, updated_at)
              values (${org}, ${person}, ${ask}, ${doneSeq}, now())
            `);
            const undo = run(
              mark(org, CHARLIE, {
                ask,
                mark: "kept",
                keptSeq: cause.event.seq,
              }).pipe(Effect.either)
            );
            const blocked = await Effect.runPromise(
              Effect.promise(async () => {
                const { rows } = await tx.execute(sql`
                select 1 from pg_locks
                where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))
              `);
                return rows.length > 0;
              }).pipe(
                Effect.delay("10 millis"),
                Effect.repeat({ until: (waiting) => waiting, times: 100 })
              )
            );
            expect(blocked).toBe(true);
            return { undo };
          })
        );

        expect(yield* Effect.promise(() => undo)).toMatchObject({
          _tag: "Left",
          left: { _tag: "AskNotFound", ask },
        });
        expect(
          yield* rows(sql`
            select done_seq, kept_seq from ledger.inbox_marks
            where org_id = ${org} and person_id = ${person} and ask_id = ${ask}
          `)
        ).toEqual([{ done_seq: String(doneSeq), kept_seq: null }]);
        expect(yield* stages(org, CHARLIE)).toEqual({
          needsYou: [],
          done: [ask],
        });
      })
  );

  test.effect(
    "Undo can keep a later clearing reply with a lower sequence",
    () =>
      Effect.gen(function* () {
        const org = "org_marks_keep_event_order";
        const id = askId(1);
        const root = message(1);
        const now = yield* Clock.currentTimeMillis;
        const at = (minutes: number) =>
          new Date(now + minutes * 60_000).toISOString();
        yield* join(org, CHARLIE);
        const request = yield* post(org, root, undefined, { at: at(-25) });
        yield* ask(org, { id, root, event: request });
        const later = yield* post(org, root, DAN, { at: at(-5) });
        const withdrawal = yield* post(org, message(2), MAYA, { at: at(-15) });
        yield* label(org, withdrawal, "withdraws", 0.9, id);

        const [first] = yield* group(org, CHARLIE, "done");
        const withdrawalCause = first?.cause;
        if (withdrawalCause?._tag !== "resolved") {
          throw new Error("Expected a resolved cause");
        }
        expect(String(withdrawalCause.event.id)).toBe(withdrawal);
        yield* Effect.orDie(
          mark(org, CHARLIE, {
            ask: id,
            mark: "kept",
            keptSeq: withdrawalCause.event.seq,
          })
        );

        yield* label(org, later, "answers", 0.9, id);
        const [second] = yield* group(org, CHARLIE, "done");
        const laterCause = second?.cause;
        if (laterCause?._tag !== "resolved") {
          throw new Error("Expected a resolved cause");
        }
        expect(String(laterCause.event.id)).toBe(later);
        yield* Effect.orDie(
          mark(org, CHARLIE, {
            ask: id,
            mark: "kept",
            keptSeq: laterCause.event.seq,
          })
        );

        expect(yield* stages(org, CHARLIE)).toEqual({
          needsYou: [id],
          done: [],
        });
      })
  );

  test.effect("not mine hides an item and unmark restores it", () =>
    Effect.gen(function* () {
      const org = "org_marks_dismiss";
      yield* opened(org);
      yield* Effect.orDie(
        mark(org, CHARLIE, { ask: askId(1), mark: "not_mine" })
      );
      expect(yield* stages(org, CHARLIE)).toEqual({ needsYou: [], done: [] });
      const kept = yield* inbox(org, CHARLIE, (store) =>
        store.get(askId(1))
      ).pipe(Effect.orDie);
      expect(kept.item.ask).toBe(askId(1));
      yield* Effect.orDie(
        inbox(org, CHARLIE, (store) => store.unmark(askId(1)))
      );
      expect((yield* stages(org, CHARLIE)).needsYou).toEqual([askId(1)]);
    })
  );

  test.effect("a snooze ends at its time", () =>
    Effect.gen(function* () {
      const org = "org_marks_snooze";
      yield* TestClock.setTime(Date.now());
      yield* opened(org);
      const until = DateTime.unsafeMake(Date.now() + 60 * 60 * 1000);
      yield* Effect.orDie(
        mark(org, CHARLIE, { ask: askId(1), mark: "snoozed", until })
      );
      expect((yield* stages(org, CHARLIE)).needsYou).toEqual([]);
      yield* TestClock.adjust("2 hours");
      expect((yield* stages(org, CHARLIE)).needsYou).toEqual([askId(1)]);
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("seen reads an item until a later ask", () =>
    Effect.gen(function* () {
      const org = "org_marks_seen";
      yield* opened(org);
      yield* Effect.orDie(
        inbox(org, CHARLIE, (store) => store.seen([askId(1)]))
      );
      const [read] = yield* group(org, CHARLIE, "needsYou");
      expect(read?.unread).toBe(false);
      const [other] = yield* group(org, DAN, "needsYou");
      expect(other?.unread).toBe(true);
      const bump = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event: bump });
      const [again] = yield* group(org, CHARLIE, "needsYou");
      expect(again?.unread).toBe(true);
    })
  );

  test.effect("nobody can mark an ask addressed to someone else", () =>
    Effect.gen(function* () {
      const org = "org_marks_other";
      yield* opened(org);
      const refused = yield* Effect.exit(
        mark(org, DAN, { ask: askId(1), mark: "done" })
      );
      expect(Exit.isFailure(refused)).toBe(true);
      expect((yield* stages(org, CHARLIE)).needsYou).toEqual([askId(1)]);
    })
  );
});
