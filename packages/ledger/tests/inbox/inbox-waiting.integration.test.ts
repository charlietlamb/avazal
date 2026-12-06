import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { work } from "../support/test-store";
import { derive, link, message, pr, stamp } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  DAN,
  inbox,
  inboxLayer,
  join,
  label,
  MAYA,
  post,
} from "./inbox-support";

const waiting = (org: string, ref: string) =>
  Effect.map(work(org, ref), (view) =>
    view.waiting.map((row) =>
      [row.ask, row.stage, row.addressee.actor].map(String)
    )
  );

const chained = (org: string, root: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* join(org, DAN);
    yield* stamp(org, pr(1), { state: "open" });
    yield* stamp(org, pr(2), { state: "open" });
    const cursor = yield* derive(org, 0);
    const event = yield* post(org, message(1));
    yield* ask(org, { id: askId(1), root, event });
    yield* ask(org, { id: askId(2), root, event, addressee: DAN });
    yield* post(org, root, CHARLIE);
    return cursor;
  });

it.live(inboxLayer)("chain waiting rows", (test) => {
  test.effect(
    "needs you first, then waiting, and marks never change them",
    () =>
      Effect.gen(function* () {
        const org = "org_waiting_marks";
        yield* chained(org, pr(1));
        const expected = [
          [askId(2), "needsYou", DAN],
          [askId(1), "waiting", CHARLIE],
        ];
        expect(yield* waiting(org, pr(1))).toEqual(expected);
        yield* inbox(org, DAN, (store) =>
          store.mark({ ask: askId(2), mark: "not_mine" })
        ).pipe(Effect.orDie);
        yield* inbox(org, CHARLIE, (store) =>
          store.mark({ ask: askId(1), mark: "done" })
        ).pipe(Effect.orDie);
        expect(yield* waiting(org, pr(1))).toEqual(expected);
      })
  );

  test.effect("each stage is ordered by the latest ask, not by priority", () =>
    Effect.gen(function* () {
      const org = "org_waiting_order";
      yield* join(org, DAN);
      yield* stamp(org, pr(1), { state: "open" });
      yield* derive(org, 0);
      const older = yield* post(org, message(1));
      const newer = yield* post(org, message(2));
      yield* ask(org, {
        id: askId(1),
        root: pr(1),
        event: older,
        addressee: DAN,
        kind: "decide",
      });
      yield* ask(org, {
        id: askId(2),
        root: pr(1),
        event: newer,
        addressee: DAN,
      });
      expect((yield* waiting(org, pr(1))).map(([id]) => id)).toEqual([
        askId(2),
        askId(1),
      ]);
    })
  );

  test.effect("the rows follow a chain merge", () =>
    Effect.gen(function* () {
      const org = "org_waiting_merge";
      const cursor = yield* chained(org, pr(2));
      yield* link(org, pr(1), pr(2));
      yield* derive(org, cursor);
      expect((yield* waiting(org, pr(1))).map(([id]) => id)).toEqual([
        askId(2),
        askId(1),
      ]);
    })
  );

  test.effect("an unlinked addressee is named by their own messages", () =>
    Effect.gen(function* () {
      const org = "org_waiting_named";
      yield* join(org, CHARLIE);
      yield* stamp(org, pr(1), { state: "open" });
      yield* derive(org, 0);
      yield* post(org, message(2), MAYA, { name: "Maya Patel" });
      const event = yield* post(org, message(1), CHARLIE);
      yield* ask(org, {
        id: askId(1),
        root: pr(1),
        event,
        asker: CHARLIE,
        addressee: MAYA,
      });
      const view = yield* work(org, pr(1));
      expect(
        view.waiting.map(({ addressee }) => [addressee.actor, addressee.name])
      ).toEqual([[MAYA, "Maya Patel"]]);
    })
  );

  test.effect("a withdrawn ask leaves the rows", () =>
    Effect.gen(function* () {
      const org = "org_waiting_done";
      yield* chained(org, pr(1));
      const never = yield* post(org, pr(1), MAYA);
      yield* label(org, never, "withdraws", 0.9, askId(2));
      expect((yield* waiting(org, pr(1))).map(([id]) => id)).toEqual([
        askId(1),
      ]);
    })
  );
});
