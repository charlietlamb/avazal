import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { derive, link, message, pr, stamp, ticket } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  group,
  inbox,
  inboxLayer,
  join,
  post,
} from "./inbox-support";

const shown = (org: string) =>
  Effect.map(group(org, CHARLIE, "needsYou"), (items) =>
    items.map(({ shownAs, cause }) => [shownAs, cause?._tag])
  );

const toldThenReopened = (org: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* stamp(org, ticket(1), { state: "open" });
    yield* stamp(org, pr(1), { state: "open" });
    yield* link(org, pr(1), ticket(1));
    let cursor = yield* derive(org, 0);
    const event = yield* post(org, message(1));
    yield* ask(org, { id: askId(1), root: ticket(1), event });
    yield* post(org, ticket(1), CHARLIE);
    yield* stamp(org, pr(1), { state: "merged" });
    yield* stamp(org, ticket(1), { state: "done" });
    cursor = yield* derive(org, cursor);
    expect(yield* shown(org)).toEqual([["tell", "finished"]]);
    yield* post(org, ticket(1), CHARLIE);
    expect(yield* shown(org)).toEqual([]);
    yield* stamp(org, ticket(1), { state: "in_progress" });
    yield* derive(org, cursor);
  });

it.live(inboxLayer)("inbox reopen", (test) => {
  test.effect("a chain reopened after telling asks to tell again", () =>
    Effect.gen(function* () {
      const org = "org_inbox_reopen";
      yield* toldThenReopened(org);
      expect(yield* shown(org)).toEqual([["tell", "reopened"]]);
      const { item } = yield* inbox(org, CHARLIE, (store) =>
        store.get(askId(1))
      ).pipe(Effect.orDie);
      expect(item.exit).toBe("tell");
    })
  );

  test.effect("a reopened chain keeps the finish that came before it", () =>
    Effect.gen(function* () {
      const org = "org_inbox_reopen_finish";
      yield* join(org, CHARLIE);
      yield* stamp(org, ticket(1), { state: "open" });
      const cursor = yield* derive(org, 0);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: ticket(1), event });
      yield* post(org, ticket(1), CHARLIE);
      yield* stamp(org, ticket(1), { state: "done" });
      const closed = yield* derive(org, cursor);
      yield* stamp(org, ticket(1), { state: "in_progress" });
      yield* derive(org, closed);
      const [item] = yield* group(org, CHARLIE, "needsYou");
      expect(item?.cause).toMatchObject({
        _tag: "finished",
        news: "rollingOut",
      });
    })
  );
});
