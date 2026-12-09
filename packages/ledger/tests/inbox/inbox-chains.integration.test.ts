import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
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
  group,
  inbox,
  inboxLayer,
  join,
  post,
} from "./inbox-support";

const opened = (org: string, root: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* stamp(org, pr(1), { state: "open" });
    const cursor = yield* derive(org, 0);
    const event = yield* post(org, message(1));
    yield* ask(org, { id: askId(1), root, event });
    return cursor;
  });

const shipped = (org: string) =>
  Effect.gen(function* () {
    yield* stamp(org, pr(1), { state: "merged" });
    yield* write(org, deploy(1), "github.deployment.success");
    yield* link(org, deploy(1), pr(1), "ships");
    yield* derive(org, 0);
  });

it.live(inboxLayer)("inbox chains", (test) => {
  test.effect("a chain that ships keeps the merge as its clear cause", () =>
    Effect.gen(function* () {
      const org = "org_inbox_shipped";
      yield* opened(org, pr(1));
      yield* shipped(org);
      expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
      const { item } = yield* inbox(org, CHARLIE, (store) =>
        store.get(askId(1))
      ).pipe(Effect.orDie);
      expect(item.stage).toBe("done");
      expect(item.cause).toMatchObject({
        _tag: "finished",
        event: { type: "github.pull_request.merged" },
      });
      expect(item.exit).toBeUndefined();
    })
  );

  test.effect("an answered request waits on its chain, then asks to tell", () =>
    Effect.gen(function* () {
      const org = "org_inbox_tell";
      yield* opened(org, pr(1));
      yield* post(org, pr(1), CHARLIE);
      const [waiting] = yield* group(org, CHARLIE, "waiting");
      expect(waiting?.cause).toMatchObject({
        _tag: "resolved",
        by: "answered",
      });
      expect(yield* counts(org, CHARLIE)).toEqual({
        needsYou: 0,
        waiting: 1,
        hidden: 0,
      });
      yield* shipped(org);
      const [tell] = yield* group(org, CHARLIE, "needsYou");
      expect([tell?.shownAs, tell?.cause?._tag]).toEqual(["tell", "finished"]);
      yield* post(org, pr(1), CHARLIE);
      expect((yield* group(org, CHARLIE, "done")).map((i) => i.ask)).toEqual([
        askId(1),
      ]);
    })
  );

  test.effect("a chain merge keeps the item on the surviving chain", () =>
    Effect.gen(function* () {
      const org = "org_inbox_merge";
      yield* stamp(org, pr(2), { state: "open" });
      const cursor = yield* opened(org, pr(2));
      yield* link(org, pr(1), pr(2));
      yield* derive(org, cursor);
      const [item] = yield* group(org, CHARLIE, "needsYou");
      expect(String(item?.chain?.id)).toBe(idOf(org, pr(2)));
      expect(item?.exit).toBe("replyOrShip");
    })
  );

  test.effect(
    "a rejected link brings a waiting item back as no longer linked",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_unlinked";
        const cursor = yield* opened(org, message(1));
        yield* link(org, message(1), pr(1));
        const linked = yield* derive(org, cursor);
        yield* post(org, message(1), CHARLIE);
        expect(yield* counts(org, CHARLIE)).toEqual({
          needsYou: 0,
          waiting: 1,
          hidden: 0,
        });
        yield* link(org, message(1), pr(1), "implements", "rejected");
        yield* derive(org, linked);
        const [item] = yield* group(org, CHARLIE, "needsYou");
        expect(item?.cause).toMatchObject({
          _tag: "unlinked",
          from: { id: idOf(org, pr(1)) },
        });
        expect(item?.unread).toBe(true);
      })
  );
});
