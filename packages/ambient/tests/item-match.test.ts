import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import type {
  ItemVerdict,
  MatchedItem,
} from "@avazal/schema/ambient/triggers/item-list";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { type Trigger, whenOf } from "@avazal/schema/ambient/triggers/trigger";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ItemMove } from "@avazal/schema/tasks/item-move";
import {
  ITEM_SHORTLIST,
  itemP,
  type ListItem,
  matchedItems,
  settled,
  shortlist,
} from "../src/domain/triggers/item-match";

const CONVERSATION = ConversationId.make("chcv_todo");
const LIST = ExternalId.make("F0TODO");
const LIST_KEY = "chcv_todo/F0TODO";

const item = (
  itemId: string,
  title: string,
  { done = false, at = 0 }: { done?: boolean; at?: number } = {}
): ListItem => ({
  conversationId: CONVERSATION,
  listId: LIST,
  itemId,
  title,
  done,
  updatedAt: new Date(at),
});

const said = (text: string, urls: readonly string[] = []) => ({
  message: {
    source: "chat" as const,
    conversationId: "chcv_eng",
    id: "1.0001",
  },
  text,
  urls,
});

const filler = Array.from({ length: 12 }, (_, index) =>
  item(`Rec0F${index}`, `Unrelated chore ${index}`, { at: 1000 + index })
);

const firstTitle = (items: readonly ListItem[], text: string) =>
  shortlist(items, said(text))[0]?.title;

describe("shortlist", () => {
  test("IM-01 keeps at most a handful of candidates, the closest first", () => {
    const found = shortlist(
      [...filler, item("Rec0A", "Fix export button")],
      said("I fixed the export button, it works now")
    );
    expect(found).toHaveLength(ITEM_SHORTLIST);
    expect(found[0]).toEqual({
      id: "chcv_todo/F0TODO/Rec0A",
      list: LIST_KEY,
      title: "Fix export button",
      done: false,
      linked: false,
    });
  });

  test("IM-02 a paraphrase still reaches the model among a long list", () => {
    expect(
      firstTitle(
        [...filler, item("Rec0A", "Fix export button")],
        "the export btn works again"
      )
    ).toBe("Fix export button");
  });

  test("IM-03 a one-word title is a candidate", () => {
    expect(
      firstTitle(
        [...filler, item("Rec0O", "Onboarding")],
        "onboarding list went out"
      )
    ).toBe("Onboarding");
  });

  test("IM-04 a title in a script without spaces is matched by its characters", () => {
    expect(
      firstTitle([...filler, item("Rec0Z", "修复导出按钮")], "导出按钮修好了")
    ).toBe("修复导出按钮");
  });

  test("IM-05 a recently done item is a candidate, so a message can reopen it", () => {
    const found = shortlist(
      [...filler, item("Rec0P", "Write the parity report", { done: true })],
      said("Write the parity report again, it's stale")
    );
    expect(found[0]).toMatchObject({
      title: "Write the parity report",
      done: true,
    });
  });

  test("IM-06 a link to the item puts it first whatever the text says", () => {
    const found = shortlist(
      [...filler, item("Rec0B", "Write release notes")],
      said("done", [
        "https://acme.slack.com/lists/T0ACME/F0TODO?record_id=Rec0B",
      ])
    );
    expect(found[0]).toMatchObject({
      id: "chcv_todo/F0TODO/Rec0B",
      linked: true,
    });
  });

  test("IM-07 similar titles are both kept for the model to tell apart", () => {
    const titles = shortlist(
      [
        ...filler,
        item("Rec0D", "Fix the login redirect on desktop"),
        item("Rec0M", "Fix the login redirect on mobile"),
      ],
      said("Fixed the login redirect on desktop, mobile still open")
    )
      .slice(0, 2)
      .map(({ title }) => title)
      .toSorted();
    expect(titles).toEqual([
      "Fix the login redirect on desktop",
      "Fix the login redirect on mobile",
    ]);
  });

  test("IM-08 with no signal, open and recently changed items come first", () => {
    const found = shortlist(
      [
        item("Rec0OLD", "Old chore", { at: 1 }),
        item("Rec0DONE", "Done chore", { done: true, at: 5000 }),
        item("Rec0NEW", "New chore", { at: 4000 }),
      ],
      said("anyone around?")
    );
    expect(found.map(({ title }) => title)).toEqual([
      "New chore",
      "Old chore",
      "Done chore",
    ]);
  });
});

const verdict = (
  itemId: string,
  move: ItemMove,
  about: number,
  moveP: number,
  list = LIST_KEY
): ItemVerdict => ({
  id: `${list}/${itemId}`,
  list,
  title: itemId,
  about: Probability.make(about),
  move,
  moveP: Probability.make(moveP),
});

const trigger = (updates: boolean) =>
  ({
    when: whenOf({
      _tag: "Message",
      events: ANY,
      conditions: [{ fieldId: "item", op: { _tag: "Is", values: [LIST_KEY] } }],
    }),
    routes: updates
      ? [
          {
            _tag: "List",
            conversationId: CONVERSATION,
            listId: LIST,
            action: "update",
          },
        ]
      : [],
  }) as unknown as Trigger;

describe("matchedItems", () => {
  const verdicts = [
    verdict("A", "done", 0.97, 0.9),
    verdict("B", "none", 0.95, 0.9),
    verdict("C", "blocked", 0.99, 0.95),
    verdict("D", "done", 0.99, 0.99, "chcv_todo/F0ELSE"),
  ];

  test("IM-09 a trigger that updates items takes every item with a move, surest first, scored by the move", () => {
    expect(
      matchedItems(trigger(true), verdicts).map(
        ({ title, move, p }) => `${title} ${move} ${p}`
      )
    ).toEqual(["C blocked 0.95", "A done 0.9"]);
  });

  test("IM-10 a trigger that only watches takes items the message is about, scored by aboutness", () => {
    expect(
      matchedItems(trigger(false), verdicts).map(
        ({ title, p }) => `${title} ${p}`
      )
    ).toEqual(["C 0.99", "A 0.97", "B 0.95"]);
  });
});

describe("settled", () => {
  const BAR = 0.86;
  const matched = (title: string, move: ItemMove, p: number): MatchedItem => ({
    id: title,
    list: LIST_KEY,
    title,
    move,
    p: Probability.make(p),
  });
  const shown = (items: readonly MatchedItem[]) =>
    settled(items, BAR).map(
      ({ title, ask }) => `${title}${ask === true ? " ask" : ""}`
    );
  const DESKTOP = "Fix the login redirect on desktop";
  const MOBILE = "Fix the login redirect on mobile";

  test("IM-11 look-alike todos judged the same way are both asked about, not picked", () => {
    const items = [
      matched(DESKTOP, "done", 0.95),
      matched(MOBILE, "done", 0.9),
    ];
    expect(shown(items)).toEqual([`${DESKTOP} ask`, `${MOBILE} ask`]);
    expect(Number(itemP(items, BAR))).toBe(0.95);
  });

  test("IM-12 two plausible todos below the bar are asked about, and the item condition holds", () => {
    const items = [
      matched("Send Acme their invoice", "done", 0.7),
      matched("Chase Globex for payment", "done", 0.62),
    ];
    expect(shown(items)).toEqual([
      "Send Acme their invoice ask",
      "Chase Globex for payment ask",
    ]);
    expect(Number(itemP(items, BAR))).toBe(BAR);
  });

  test("IM-13 distinct todos that clear the bar are both moved without asking", () => {
    expect(
      shown([
        matched("Write release notes", "done", 0.95),
        matched("Record the demo video", "done", 0.9),
      ])
    ).toEqual(["Write release notes", "Record the demo video"]);
  });

  test("IM-14 one weak todo beside a sure one is dropped, and one weak todo alone fires nothing", () => {
    const weak = matched("Rotate the API signing keys", "blocked", 0.6);
    expect(
      shown([matched("Add rate limiting to the API", "done", 0.95), weak])
    ).toEqual(["Add rate limiting to the API"]);
    expect(shown([weak])).toEqual([]);
    expect(Number(itemP([weak], BAR))).toBe(0.6);
  });

  test("IM-15 look-alikes judged different ways are each moved on their own", () => {
    expect(
      shown([matched(DESKTOP, "done", 0.95), matched(MOBILE, "blocked", 0.9)])
    ).toEqual([DESKTOP, MOBILE]);
  });
});
