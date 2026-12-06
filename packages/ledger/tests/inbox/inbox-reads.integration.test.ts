import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Exit } from "effect";
import {
  deploy,
  derive,
  idOf,
  link,
  message,
  pr,
  stamp,
  write,
} from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  counts,
  DAN,
  group,
  inbox,
  inboxLayer,
  join,
  post,
} from "./inbox-support";

const shown = (items: readonly { ask: string; shownAs?: string }[]) =>
  items.map((item) => [item.ask, item.shownAs]);

it.live(inboxLayer)("inbox reads", (test) => {
  test.effect("an open mention needs a reply where it was asked", () =>
    Effect.gen(function* () {
      const org = "org_inbox_mention";
      yield* join(org, CHARLIE);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event });
      const [item] = yield* group(org, CHARLIE, "needsYou");
      expect(item).toMatchObject({
        ask: askId(1),
        shownAs: "reply",
        place: { source: "slack", name: "#support" },
        exit: "reply",
        unread: true,
        cause: { _tag: "asked", event: { id: event } },
      });
      expect(yield* counts(org, CHARLIE)).toEqual({ needsYou: 1, waiting: 0 });
    })
  );

  test.effect("decide ranks first, then the newest ask, paged by cursor", () =>
    Effect.gen(function* () {
      const org = "org_inbox_order";
      yield* join(org, CHARLIE);
      for (const n of [1, 2, 3]) {
        const event = yield* post(org, message(n));
        yield* ask(org, {
          id: askId(n),
          root: message(n),
          event,
          ...(n === 1 ? { kind: "decide", reason: "review" } : {}),
        });
      }
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const page = yield* inbox(org, CHARLIE, (store) =>
          store.list({
            group: "needsYou",
            limit: 1,
            ...(cursor ? { cursor } : {}),
          })
        ).pipe(Effect.orDie);
        seen.push(...page.items.map((item) => item.ask));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      expect(seen).toEqual([askId(1), askId(3), askId(2)]);
    })
  );

  test.effect("another member never sees your items", () =>
    Effect.gen(function* () {
      const org = "org_inbox_private";
      yield* join(org, CHARLIE);
      yield* join(org, DAN);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event });
      expect(yield* group(org, DAN, "needsYou")).toEqual([]);
      expect(yield* counts(org, DAN)).toEqual({ needsYou: 0, waiting: 0 });
      const got = yield* Effect.exit(
        inbox(org, DAN, (store) => store.get(askId(1)))
      );
      expect(Exit.isFailure(got)).toBe(true);
    })
  );

  test.effect("a chain that ships after the ask answers it", () =>
    Effect.gen(function* () {
      const org = "org_inbox_shipped";
      yield* join(org, CHARLIE);
      yield* stamp(org, pr(1), { state: "open" });
      yield* derive(org, 0);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: pr(1), event });
      expect(shown(yield* group(org, CHARLIE, "needsYou"))).toEqual([
        [askId(1), "reply"],
      ]);
      yield* stamp(org, pr(1), { state: "merged" });
      yield* write(org, deploy(1), "github.deployment.success");
      yield* link(org, deploy(1), pr(1), "ships");
      yield* derive(org, 0);
      const [done] = yield* group(org, CHARLIE, "done");
      expect(done?.cause).toMatchObject({ _tag: "finished", news: "live" });
      expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
      const { item } = yield* inbox(org, CHARLIE, (store) =>
        store.get(askId(1))
      ).pipe(Effect.orDie);
      expect(item.stage).toBe("done");
      expect(item.cause).toMatchObject({ _tag: "finished", news: "live" });
      expect(item.exit).toBeUndefined();
    })
  );

  test.effect("a chain merge keeps the item on the surviving chain", () =>
    Effect.gen(function* () {
      const org = "org_inbox_merge";
      yield* join(org, CHARLIE);
      yield* stamp(org, pr(1), { state: "open" });
      yield* stamp(org, pr(2), { state: "open" });
      const cursor = yield* derive(org, 0);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: pr(2), event });
      yield* link(org, pr(1), pr(2));
      yield* derive(org, cursor);
      const [item] = yield* group(org, CHARLIE, "needsYou");
      expect(String(item?.chain?.id)).toBe(idOf(org, pr(1)));
      expect(item?.exit).toBe("replyOrShip");
    })
  );

  test.effect("get returns the thread and its files", () =>
    Effect.gen(function* () {
      const org = "org_inbox_get";
      yield* join(org, CHARLIE);
      const event = yield* post(org, message(1));
      yield* ask(org, { id: askId(1), root: message(1), event });
      const detail = yield* inbox(org, CHARLIE, (store) =>
        store.get(askId(1))
      ).pipe(Effect.orDie);
      expect(detail.item.ask).toBe(askId(1));
      expect(detail.thread.map((e) => String(e.id))).toEqual([event]);
      expect(detail.files).toEqual([
        { name: "export.csv", link: "https://files.test/export.csv" },
      ]);
    })
  );
});
