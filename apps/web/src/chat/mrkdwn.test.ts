import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import { mrkdwnToRichText } from "@/chat/mrkdwn";

describe("mrkdwnToRichText", () => {
  test("parses styles, links, mentions and broadcasts", () => {
    expect(
      mrkdwnToRichText(
        "*Invoice* <https://example.com/inv|INV-2041> for <@U0MAYA> <!here> :eyes: `code`"
      )
    ).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Invoice", style: { bold: true } },
            { _tag: "Text", text: " " },
            { _tag: "Link", url: "https://example.com/inv", text: "INV-2041" },
            { _tag: "Text", text: " for " },
            { _tag: "MemberMention", memberId: ExternalId.make("U0MAYA") },
            { _tag: "Text", text: " " },
            { _tag: "Broadcast", range: "here" },
            { _tag: "Text", text: " " },
            { _tag: "Emoji", name: "eyes" },
            { _tag: "Text", text: " " },
            { _tag: "Text", text: "code", style: { code: true } },
          ],
        },
      ],
    });
  });

  test("groups quoted lines and unescapes entities", () => {
    expect(mrkdwnToRichText("Note\n&gt; one &amp; two\n&gt; three")).toEqual({
      blocks: [
        { _tag: "Section", inlines: [{ _tag: "Text", text: "Note" }] },
        {
          _tag: "Quote",
          inlines: [{ _tag: "Text", text: "one & two\nthree" }],
        },
      ],
    });
  });
});
