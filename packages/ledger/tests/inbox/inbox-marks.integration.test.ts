import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { DateTime, Effect, Exit, TestClock, TestContext } from "effect";
import type { InboxMarkInput } from "../../src/schema/inbox-mark";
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
