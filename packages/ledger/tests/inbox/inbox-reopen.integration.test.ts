import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  deploy,
  derive,
  link,
  message,
  pr,
  stamp,
  ticket,
  write,
} from "../work/work-support";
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
    return yield* derive(org, cursor);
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

  test.effect("reopened before telling waits for the chain again", () =>
    Effect.gen(function* () {
      const org = "org_inbox_reopen_untold";
      const cursor = yield* parkedThenFinished(org, "done");
      yield* reopen(org, cursor);
      expect(yield* shown(org)).toEqual([]);
      const [item] = yield* group(org, CHARLIE, "waiting");
      expect([item?.ask, item?.exit]).toEqual([askId(1), "comesBack"]);
    })
  );

  test.effect("finished again after a reopen asks to tell that finish", () =>
    Effect.gen(function* () {
      const org = "org_inbox_reopen_refinished";
      const cursor = yield* parkedThenFinished(org, "done");
      const reopened = yield* reopen(org, cursor);
      yield* stamp(org, ticket(1), { state: "canceled" });
      yield* derive(org, reopened);
      expect(yield* shown(org)).toEqual([["tell", "finished", "wontShip"]]);
    })
  );

  test.effect("told, reopened and finished again asks to tell that", () =>
    Effect.gen(function* () {
      const org = "org_inbox_reopen_told_refinished";
      const cursor = yield* parkedThenFinished(org, "done");
      yield* post(org, ticket(1), CHARLIE);
      const reopened = yield* reopen(org, cursor);
      expect(yield* shown(org)).toEqual([["tell", "reopened", undefined]]);
      yield* stamp(org, ticket(1), { state: "canceled" });
      yield* derive(org, reopened);
      expect(yield* shown(org)).toEqual([["tell", "finished", "wontShip"]]);
    })
  );

  test.effect("a redeploy after telling stays done", () =>
    Effect.gen(function* () {
      const org = "org_inbox_redeploy";
      yield* join(org, CHARLIE);
      yield* stamp(org, pr(1), { state: "open" });
      yield* derive(org, 0);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: pr(1), event });
      yield* post(org, pr(1), CHARLIE);
      yield* stamp(org, pr(1), { state: "merged" });
      for (const n of [1, 2]) {
        yield* write(org, deploy(n), "github.deployment.success");
        yield* link(org, deploy(n), pr(1), "ships");
        yield* derive(org, 0);
        if (n === 1) {
          expect(yield* shown(org)).toEqual([["tell", "finished", "live"]]);
          yield* post(org, pr(1), CHARLIE);
        }
      }
      expect(yield* shown(org)).toEqual([]);
      const done = yield* group(org, CHARLIE, "done");
      expect(done.map((item) => item.ask)).toEqual([askId(1)]);
    })
  );
});
