import { expect, test } from "bun:test";
import type { Card } from "@avazal/schema/chat/messages/message";
import { formsCard } from "@/chat/app-content/card-layout";
import { legacyBlocks } from "@/chat/app-content/legacy-blocks";

const CARD: typeof Card.Type = {
  _tag: "Card",
  title: "#418 Hide proration",
  titleUrl: "https://github.com/avazal/core/pull/418",
  pretext: null,
  text: null,
  authorName: "danielortiz",
  authorIconUrl: null,
  fields: [{ title: "Changes", value: "+214 −38", short: true }],
  imageUrl: null,
  footer: "avazal/core",
  color: null,
};

test("a classic attachment with fields becomes title, fields and a footer line", () => {
  const blocks = legacyBlocks(CARD, "avazal/core");
  expect(blocks.map((block) => block.kind)).toEqual([
    "text",
    "fields",
    "context",
  ]);
  expect(formsCard(blocks)).toBe(true);
});
