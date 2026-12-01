import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { matchedItem, type OpenItem } from "../src/domain/triggers/item-match";

const CONVERSATION = ConversationId.make("chcv_todo");
const LIST = ExternalId.make("F0TODO");

const item = (itemId: string, title: string): OpenItem => ({
  conversationId: CONVERSATION,
  listId: LIST,
  itemId,
  title,
});

const ITEMS = [
  item("Rec0A", "Fix export button"),
  item("Rec0B", "Write release notes"),
  item("Rec0C", "Deploy"),
  item("Rec0D", "Fix export button on mobile"),
];

const said = (text: string, urls: readonly string[] = []) => ({
  message: {
    source: "chat" as const,
    conversationId: "chcv_eng",
    id: "1.0001",
  },
  text,
  urls,
});

describe("matchedItem", () => {
  test("IM-01 a message naming an open item's title matches it", () => {
    expect<unknown>(
      matchedItem(ITEMS, said("I fixed the export button, it works now"))
    ).toEqual({
      id: "chcv_todo/F0TODO/Rec0A",
      list: "chcv_todo/F0TODO",
      title: "Fix export button",
      p: 1,
    });
  });

  test("IM-02 an unrelated message matches nothing", () => {
    expect(matchedItem(ITEMS, said("Lunch at noon?"))).toBeUndefined();
    expect(matchedItem([], said("Fixed the export button"))).toBeUndefined();
  });

  test("IM-03 a one-word title never matches on its words alone", () => {
    expect(matchedItem(ITEMS, said("Deploy went fine"))).toBeUndefined();
  });

  test("IM-04 a link to the item matches it whatever the text says", () => {
    expect(
      matchedItem(
        ITEMS,
        said("done", [
          "https://acme.slack.com/lists/T0ACME/F0TODO?record_id=Rec0B",
        ])
      )
    ).toMatchObject({ id: "chcv_todo/F0TODO/Rec0B", p: 1 });
  });

  test("IM-05 a partial title scores the share of its words found", () => {
    expect<unknown>(matchedItem(ITEMS, said("the release is out"))?.p).toBe(
      1 / 3
    );
    expect(matchedItem(ITEMS, said("release notes drafted"))).toMatchObject({
      id: "chcv_todo/F0TODO/Rec0B",
      p: 2 / 3,
    });
  });

  test("IM-06 when two titles fit equally, the more specific one wins", () => {
    expect(
      matchedItem(ITEMS, said("Fixed the export button on mobile"))
    ).toMatchObject({ id: "chcv_todo/F0TODO/Rec0D", p: 1 });
  });
});
