import { describe, expect, test } from "bun:test";
import { Array as Arr, DateTime, Option } from "effect";
import { exitOf } from "../../src/inbox/exit";
import { finishOf, isReopen } from "../../src/inbox/finish";
import { itemOf } from "../../src/inbox/item-of";
import { groupPage } from "../../src/inbox/page";
import { inboxOrder, priorityOf } from "../../src/inbox/priority";
import type { ShownAs, Stage } from "../../src/schema/inbox";
import type { BoardState } from "../../src/schema/work";
import { asked, askId, at, ENG_409, event, parked } from "./inbox-facts";

const finish = event(30, "github.pull_request.merged");

describe("finishOf words Tell by the finish", () => {
  test.each([
    ["shipped", true, "live"],
    ["shipped", false, "rollingOut"],
    ["closed", false, "wontShip"],
    ["canceled", false, "wontShip"],
  ] as const)("%s, deployed %p, reads %s", (board, deployed, news) => {
    expect(finishOf(board, finish, deployed)).toEqual({ event: finish, news });
  });

  test.each([
    "todo",
    "in_progress",
    "in_review",
    "deploy_failed",
  ] as const)("%s is no finish", (board: BoardState) => {
    expect(finishOf(board, finish, false)).toBeUndefined();
  });
});

describe("isReopen reads a move from a finish back to open work", () => {
  test.each([
    [undefined, "in_progress", false],
    ["todo", "in_progress", false],
    ["shipped", "in_progress", true],
    ["closed", "todo", true],
    ["canceled", "in_review", true],
    ["shipped", "canceled", false],
    ["shipped", "shipped", false],
  ] as const)("%s to %s reopens %p", (before, board, reopened) => {
    expect(isReopen(before, board)).toBe(reopened);
  });
});

describe("exitOf", () => {
  test.each([
    ["needsYou", "reply", ENG_409, "replyOrShip"],
    ["needsYou", "reply", undefined, "reply"],
    ["waiting", undefined, ENG_409, "comesBack"],
    ["needsYou", "tell", ENG_409, "tell"],
    ["needsYou", "decide", undefined, "review"],
    ["done", undefined, ENG_409, undefined],
  ] as const)("%s as %p, linked %p, leaves by %p", (stage, shownAs, chain, exit) => {
    expect(exitOf(stage as Stage, shownAs as ShownAs | undefined, chain)).toBe(
      exit
    );
  });
});

const item = (n: number, shownAs: ShownAs | undefined, minute: number) => ({
  ask: askId(n),
  shownAs,
  lastAskedAt: DateTime.unsafeMake(at(minute)),
});

describe("priority", () => {
  test.each([
    ["decide", 1],
    ["tell", 2],
    ["reply", 3],
  ] as const)("%s ranks %d", (shownAs, rank) => {
    expect(priorityOf(item(1, shownAs, 0))).toBe(rank);
  });

  test("orders by priority, then the latest ask, then the ask id", () => {
    const items = [
      item(1, "reply", 50),
      item(2, "tell", 10),
      item(3, "decide", 5),
      item(5, "reply", 20),
      item(4, "reply", 20),
    ];
    expect(Arr.sort(items, inboxOrder).map((it) => it.ask)).toEqual(
      [3, 2, 1, 4, 5].map(askId)
    );
  });

  test("uses ask id to page between equally recent customer follow-ups", () => {
    const tell = Option.getOrThrow(
      itemOf(
        { ...parked, finish: { event: finish, news: "live" } },
        undefined,
        0
      )
    );
    const items = [{ ...tell, ask: askId(2) }, tell];
    const ranked = { items, followUps: new Set(items.map(({ ask }) => ask)) };
    const first = groupPage(ranked, "needsYou", 1);
    expect(first.items.map(({ ask }) => ask)).toEqual([askId(1)]);
    expect(first.next).toBeDefined();
    const second = groupPage(ranked, "needsYou", 1, first.next);
    expect(second.items.map(({ ask }) => ask)).toEqual([askId(2)]);
    expect(second.next).toBeUndefined();
  });

  test("pages through customer follow-ups, older blockers and routine asks", () => {
    const tell = Option.getOrThrow(
      itemOf(
        { ...parked, finish: { event: finish, news: "live" } },
        undefined,
        0
      )
    );
    const decide = (n: number, minute: number) => ({
      ...tell,
      ...item(n, "decide", minute),
    });
    const ranked = {
      items: [decide(2, 40), decide(3, 2), { ...tell, ...item(1, "tell", 1) }],
      followUps: new Set([askId(1)]),
      blockers: new Set([askId(3)]),
    };
    const first = groupPage(ranked, "needsYou", 1);
    const second = groupPage(ranked, "needsYou", 1, first.next);
    const third = groupPage(ranked, "needsYou", 1, second.next);
    expect([
      first.items[0]?.ask,
      second.items[0]?.ask,
      third.items[0]?.ask,
    ]).toEqual([askId(1), askId(3), askId(2)]);
    expect(third.next).toBeUndefined();
  });

  test("orders Waiting by the latest ask", () => {
    const items = [item(1, undefined, 5), item(2, undefined, 40)];
    expect(Arr.sort(items, inboxOrder).map((it) => it.ask)).toEqual(
      [2, 1].map(askId)
    );
  });
});

describe("itemOf", () => {
  test("a hidden ask makes no item", () => {
    expect(itemOf(asked(), { dismissed: "not_ask" }, 0)).toEqual(Option.none());
  });

  test("an item carries the ask, its place, chain, exit and link", () => {
    const facts = {
      ...parked,
      finish: { event: finish, news: "live" as const },
    };
    expect(Option.getOrThrow(itemOf(facts, undefined, 0))).toEqual({
      ask: askId(1),
      kind: "reply",
      reason: "mention",
      stage: "needsYou",
      shownAs: "tell",
      title: facts.ask.title,
      asker: facts.ask.asker,
      cause: { _tag: "finished", event: finish, news: "live" },
      place: { source: "slack", name: "#support" },
      chain: ENG_409,
      exit: "tell",
      openUrl: facts.ask.openUrl,
      lastAskedAt: facts.ask.event.occurredAt,
      unread: true,
    });
  });

  test("an item is unread until its latest ask or cause is seen", () => {
    const unread = (seenSeq: number) =>
      Option.getOrThrow(itemOf(parked, { seenSeq }, 0)).unread;
    expect(unread(19)).toBe(true);
    expect(unread(20)).toBe(false);
    expect(Option.getOrThrow(itemOf(parked, undefined, 0)).unread).toBe(true);
  });

  test("an unlinked request is unread again after the unlink", () => {
    const unlinked = { ...parked, chain: undefined, unlinkedSeq: 60 };
    const item = Option.getOrThrow(itemOf(unlinked, { seenSeq: 59 }, 0));
    expect(item.unread).toBe(true);
    expect(item.exit).toBe("reply");
  });
});
