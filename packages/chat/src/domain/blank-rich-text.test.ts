import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import { isBlankRichText } from "./blank-rich-text";

const section = (text: string) => ({
  _tag: "Section" as const,
  inlines: [{ _tag: "Text" as const, text }],
});

describe("isBlankRichText", () => {
  test("no blocks and whitespace-only text are blank", () => {
    expect([
      isBlankRichText({ blocks: [] }),
      isBlankRichText({
        blocks: [section("  \n "), { _tag: "Quote", inlines: [] }],
      }),
      isBlankRichText({
        blocks: [{ _tag: "List", style: "bullet", indent: 0, items: [[], []] }],
      }),
    ]).toEqual([true, true, true]);
  });

  test("visible text, mentions and emoji are content", () => {
    expect([
      isBlankRichText({ blocks: [section(" "), section("hi")] }),
      isBlankRichText({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "MemberMention", memberId: ExternalId.make("U1") },
            ],
          },
        ],
      }),
      isBlankRichText({
        blocks: [
          {
            _tag: "List",
            style: "ordered",
            indent: 0,
            items: [[{ _tag: "Emoji", name: "tada" }]],
          },
        ],
      }),
    ]).toEqual([false, false, false]);
  });
});
