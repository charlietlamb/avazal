import { describe, expect, test } from "bun:test";
import { Option, Schema } from "effect";
import { SharedCard, sharedTarget } from "./api";

const MALFORMED = [
  "",
  "lst_",
  "tsk_",
  "tsk_F0LIST",
  "tsk_F0LIST.",
  "tsk_.Rec0ITEM",
  "tsk_F0LIST.Rec0ITEM.extra",
  "tsk_F0LIST/Rec0ITEM",
  "lst_F0LIST/../x",
  "lst_F0 LIST",
  " lst_F0LIST",
  "lst_F0LIST\n",
  "LST_F0LIST",
  "doc_",
  "doc_F0canvas",
  "doc_F0CANVAS/x",
  "doc_F0CANVAS.Rec0ITEM",
  "arun_F0LIST",
  "lst_F0LIST%2F",
];

const KEYS = [
  "kind",
  "sharerName",
  "sharerSlackUrl",
  "source",
  "state",
  "workspaceName",
];

const leaky = {
  state: "sign_in",
  workspaceName: "Autumn",
  kind: "list",
  sharerName: "Sam",
  sharerSlackUrl: "https://slack.com/app_redirect?team=T0ACME&channel=U0SAM",
  source: { _tag: "Private" },
  title: "Q4 launch",
  items: ["secret"],
} as const;

describe("SharedCard", () => {
  test("encodes only its declared keys, never a title", () => {
    const encoded = Schema.encodeSync(SharedCard)(leaky);
    expect(Object.keys(encoded).sort()).toEqual(KEYS);
  });

  test("declares no title or content field", () => {
    expect(Object.keys(SharedCard.fields).sort()).toEqual(KEYS);
  });
});

describe("sharedTarget", () => {
  test("reads a list id, an item id and a canvas id", () => {
    const read = (id: string): unknown => Option.getOrNull(sharedTarget(id));
    expect([
      read("lst_F0LIST"),
      read("tsk_F0LIST.Rec0ITEM"),
      read("doc_F0CANVAS"),
    ]).toEqual([
      { _tag: "List", fileId: "F0LIST" },
      { _tag: "Item", fileId: "F0LIST", itemId: "Rec0ITEM" },
      { _tag: "Canvas", fileId: "F0CANVAS" },
    ]);
  });

  test("SP-15 a malformed id is no target, so the page shows the gone card", () => {
    expect(MALFORMED.filter((id) => Option.isSome(sharedTarget(id)))).toEqual(
      []
    );
  });
});
