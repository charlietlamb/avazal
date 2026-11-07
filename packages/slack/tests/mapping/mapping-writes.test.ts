import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Option } from "effect";
import { resolveAppAction } from "../../src/mapping/messages/app-actions";
import { fallbackText } from "../../src/mapping/mrkdwn/fallback-text";
import { fromRichTextBlocks } from "../../src/mapping/rich-text/rich-text";
import { toRichTextBlock } from "../../src/mapping/rich-text/to-rich-text-block";

const id = (value: string) => ExternalId.make(value);

const everything: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "Text", text: "bold ", style: { bold: true } },
        { _tag: "Text", text: "italic ", style: { italic: true } },
        { _tag: "Text", text: "strike ", style: { strike: true } },
        { _tag: "Text", text: "underline ", style: { underline: true } },
        { _tag: "Text", text: "code ", style: { code: true } },
        {
          _tag: "Text",
          text: "all ",
          style: { bold: true, italic: true, underline: true },
        },
        { _tag: "Link", url: "https://useautumn.com", text: "Autumn" },
        {
          _tag: "Link",
          url: "https://x.dev",
          text: "styled",
          style: { bold: true },
        },
        { _tag: "Link", url: "https://bare.dev" },
        { _tag: "MemberMention", memberId: id("U0MAYA") },
        { _tag: "ConversationMention", conversationExternalId: id("C0ENG") },
        { _tag: "GroupMention", groupId: id("S0ENG") },
        { _tag: "Broadcast", range: "here" },
        { _tag: "Broadcast", range: "channel" },
        { _tag: "Broadcast", range: "everyone" },
        { _tag: "Emoji", name: "rocket" },
        { _tag: "Emoji", name: "wave", skinTone: 4 },
        {
          _tag: "Date",
          at: new Date(1_792_972_800_000),
          format: "{date_short}",
          fallback: "Oct 24",
        },
      ],
    },
    {
      _tag: "List",
      style: "bullet",
      indent: 0,
      items: [[{ _tag: "Text", text: "one" }], [{ _tag: "Text", text: "two" }]],
    },
    {
      _tag: "List",
      style: "ordered",
      indent: 1,
      items: [[{ _tag: "Text", text: "nested" }]],
    },
    { _tag: "Quote", inlines: [{ _tag: "Text", text: "quoted & <ok>" }] },
    {
      _tag: "Code",
      inlines: [
        { _tag: "Text", text: "bun test " },
        { _tag: "Link", url: "https://bun.sh" },
      ],
      language: "ts",
    },
    { _tag: "Code", inlines: [{ _tag: "Text", text: "plain" }] },
  ],
};

describe("RichText through Slack rich_text", () => {
  test("every block, inline and style survives a JSON round trip", () => {
    const wire: readonly unknown[] = JSON.parse(
      JSON.stringify([toRichTextBlock(everything)])
    );
    expect(fromRichTextBlocks(wire)).toEqual(Option.some(everything));
  });

  test("underline is written as Slack's underline style", () => {
    expect(
      toRichTextBlock({
        blocks: [
          {
            _tag: "Section",
            inlines: [{ _tag: "Text", text: "u", style: { underline: true } }],
          },
        ],
      })
    ).toEqual({
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [{ type: "text", text: "u", style: { underline: true } }],
        },
      ],
    });
  });
});

describe("fallbackText", () => {
  test("writes mrkdwn with mentions, links and escaped text", () => {
    expect(fallbackText(everything)).toBe(
      [
        "bold italic strike underline code all <https://useautumn.com|Autumn><https://x.dev|styled><https://bare.dev><@U0MAYA><#C0ENG><!subteam^S0ENG><!here><!channel><!everyone>:rocket::wave:Oct 24",
        "• one\n• two",
        "    1. nested",
        "> quoted &amp; &lt;ok&gt;",
        "```bun test <https://bun.sh>```",
        "```plain```",
      ].join("\n")
    );
  });
});

const approval = [
  { type: "section", text: { type: "mrkdwn", text: "*Refund request*" } },
  {
    type: "actions",
    block_id: "refund",
    elements: [{ type: "button", action_id: "approve", value: "refund" }],
  },
  {
    type: "context",
    elements: [{ type: "mrkdwn", text: "expires in 48h" }],
  },
];

const poll = [
  {
    type: "actions",
    block_id: "poll",
    elements: [
      "A · Usage-first (2)",
      "B · Seats-first (0)",
      "C · Calculator (1)",
    ].map((label, index) => ({
      type: "button",
      text: { type: "plain_text", text: label, emoji: true },
      action_id: `vote_${"ABC"[index]}`,
      value: "ABC"[index],
    })),
  },
];

const act = (actionId: string, value: string | null) => ({
  actionId,
  actorMemberId: id("U0CHARLIE"),
  blockId: null,
  stamp: "09:30",
  value,
});

describe("resolveAppAction", () => {
  test("approve drops the actions and context, then signs the message", () => {
    expect(resolveAppAction(approval, act("approve", "refund"))).toEqual({
      _tag: "Update",
      text: "Refund approved",
      blocks: [
        approval[0],
        {
          type: "context",
          elements: [
            {
              type: "mrkdwn",
              text: ":white_check_mark: Refund approved by <@U0CHARLIE> · 09:30",
            },
          ],
        },
      ],
    });
  });

  test("deny resolves without a reason", () => {
    expect(resolveAppAction(approval, act("deny", "refund"))).toMatchObject({
      _tag: "Update",
      text: "Refund denied",
    });
  });

  test("a vote adds one to the chosen option", () => {
    const resolved = resolveAppAction(poll, act("vote_B", "B"));
    expect(
      resolved._tag === "Update"
        ? resolved.blocks.flatMap((block) =>
            Array.isArray(block.elements)
              ? block.elements.map(
                  (element: { text: { text: string } }) => element.text.text
                )
              : []
          )
        : []
    ).toEqual([
      "A · Usage-first (2)",
      "B · Seats-first (1)",
      "C · Calculator (1)",
    ]);
  });

  test("dialog actions and messages without blocks are unsupported", () => {
    expect(resolveAppAction(approval, act("edit_discount", "plan"))).toEqual({
      _tag: "Unsupported",
      reason: "this action opens a dialog in the app",
    });
    expect(resolveAppAction(null, act("approve", "refund"))).toEqual({
      _tag: "Unsupported",
      reason: "this message has no actions",
    });
  });
});
