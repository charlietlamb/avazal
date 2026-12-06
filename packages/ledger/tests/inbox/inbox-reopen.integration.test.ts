import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { derive, message, stamp, ticket } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  group,
  inboxLayer,
  join,
  post,
} from "./inbox-support";

const shown = (org: string) =>
  Effect.map(group(org, CHARLIE, "needsYou"), (items) =>
    items.map(({ shownAs, cause }) => [
      shownAs,
      cause?._tag,
      cause?._tag === "finished" ? cause.news : undefined,
    ])
  );

const parkedThenFinished = (org: string, state: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* stamp(org, ticket(1), { state: "open" });
    const cursor = yield* derive(org, 0);
    const event = yield* post(org, message(1));
    yield* ask(org, { id: askId(1), root: ticket(1), event });
    yield* post(org, ticket(1), CHARLIE);
    yield* stamp(org, ticket(1), { state });
    return yield* derive(org, cursor);
  });

const reopen = (org: string, cursor: number) =>
  Effect.gen(function* () {
    yield* stamp(org, ticket(1), { state: "in_progress" });
    yield* stamp(org, ticket(1), { state: "in_progress", title: "edited" });
    yield* derive(org, cursor);
  });

it.live(inboxLayer)("inbox reopen", (test) => {
  for (const [state, news] of [
    ["done", "rollingOut"],
    ["canceled", "wontShip"],
  ] as const) {
    test.effect(
      `a ${state} Linear chain, told and then reopened, asks to tell again`,
      () =>
        Effect.gen(function* () {
          const org = `org_inbox_reopen_${state}`;
          const cursor = yield* parkedThenFinished(org, state);
          expect(yield* shown(org)).toEqual([["tell", "finished", news]]);
          yield* post(org, ticket(1), CHARLIE);
          expect(yield* shown(org)).toEqual([]);
          yield* reopen(org, cursor);
          expect(yield* shown(org)).toEqual([["tell", "reopened", undefined]]);
        })
    );
  }

  test.effect("reopened before telling keeps the finish, not row 10", () =>
    Effect.gen(function* () {
      const org = "org_inbox_reopen_untold";
      const cursor = yield* parkedThenFinished(org, "done");
      yield* reopen(org, cursor);
      expect(yield* shown(org)).toEqual([["tell", "finished", "rollingOut"]]);
    })
  );
});
