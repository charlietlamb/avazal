import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { createdIds } from "../support/test-store";
import {
  deploy,
  derive,
  idOf,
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
  counts,
  group,
  inbox,
  inboxLayer,
  join,
  MAYA,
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
  test.effect(
    "keeps one actionable row per chain before counting and paging",
    () =>
      Effect.gen(function* () {
        const org = "org_inbox_one_per_chain";
        yield* opened(org, pr(1));
        const now = yield* Clock.currentTimeMillis;
        const at = (seconds: number) =>
          new Date(now - seconds * 1000).toISOString();
        for (const [id, root, seconds] of [
          [2, pr(1), 10],
          [3, message(3), 20],
          [4, message(4), 30],
          [5, pr(1), 40],
        ] as const) {
          const event = yield* post(org, message(id), MAYA, {
            at: at(seconds),
          });
          yield* ask(org, { id: askId(id), root, event });
        }
        yield* inbox(org, CHARLIE, (store) =>
          store.mark({ ask: askId(1), mark: "done" })
        ).pipe(Effect.orDie);
        const {
          items,
          counts: totals,
          nextCursor,
        } = yield* inbox(org, CHARLIE, (store) =>
          store.list({ group: "needsYou", limit: 1 })
        ).pipe(Effect.orDie);
        expect(items.map(({ ask }) => ask)).toEqual([askId(2)]);
        expect(totals.needsYou).toBe(3);
        expect(nextCursor).not.toBeNull();
        const rest = yield* inbox(org, CHARLIE, (store) =>
          store.list({
            group: "needsYou",
            limit: 2,
            cursor: nextCursor ?? undefined,
          })
        ).pipe(Effect.orDie);
        expect(rest.items.map(({ ask }) => ask)).toEqual([askId(3), askId(4)]);
        expect(rest.nextCursor).toBeNull();
        expect(yield* group(org, CHARLIE, "done")).toEqual([]);
        const detail = yield* inbox(org, CHARLIE, (store) =>
          store.get(askId(5))
        ).pipe(Effect.orDie);
        expect(detail.item.ask).toBe(askId(5));
      })
  );

  test.effect("an Urgent issue wins over a reply on its chain", () =>
    Effect.gen(function* () {
      const org = "org_inbox_urgent_chain";
      const root = ticket(1);
      yield* stamp(org, root, { state: "started" });
      yield* opened(org, root);
      const [event = ""] = createdIds(
        yield* write(org, root, "linear.issue.assigned", { priorityNumber: 1 })
      );
      yield* ask(org, {
        id: askId(2),
        root,
        event,
        reason: "issue",
        kind: "decide",
      });
      expect(yield* group(org, CHARLIE, "needsYou")).toMatchObject([
        { ask: askId(2), action: "urgentIssue" },
      ]);
    })
  );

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
