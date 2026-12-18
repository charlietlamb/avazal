import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { searchMatch, slackSearchQuery } from "../src/mapping/search";

const base = {
  text: "refund northwind",
  conversationId: null,
  fromMemberId: null,
  after: null,
  before: null,
  has: null,
  count: 20,
} as const;

describe("slackSearchQuery", () => {
  test("plain terms pass through trimmed", () => {
    expect(slackSearchQuery({ ...base, text: "  refund northwind " })).toBe(
      "refund northwind"
    );
  });

  test("filters become Slack modifiers", () => {
    expect(
      slackSearchQuery({
        ...base,
        conversationId: ExternalId.make("C0000000113"),
        fromMemberId: ExternalId.make("U0PRIYA"),
        after: new Date("2026-10-01T00:00:00Z"),
        before: new Date("2026-10-25T00:00:00Z"),
        has: "link",
      })
    ).toBe(
      "refund northwind in:<#C0000000113> from:<@U0PRIYA> after:2026-09-30 before:2026-10-25 has:link"
    );
  });

  test("a filter alone is still a query", () => {
    expect(slackSearchQuery({ ...base, text: "", has: "pin" })).toBe("has:pin");
  });
});

describe("searchMatch", () => {
  test("maps a match and reads the thread root from the permalink", () => {
    expect(
      searchMatch({
        channel: { id: "C0000000113" },
        ts: "1792882300.000200",
        user: "U0PRIYA",
        text: "*Refund* approved",
        permalink:
          "https://example.slack.com/archives/C0000000113/p1792882300000200?thread_ts=1792882206.393000&cid=C0000000113",
      })
    ).toEqual({
      channelName: null,
      url: "https://example.slack.com/archives/C0000000113/p1792882300000200?thread_ts=1792882206.393000&cid=C0000000113",
      conversationId: ExternalId.make("C0000000113"),
      messageId: ExternalId.make("1792882300.000200"),
      sentAt: new Date(1_792_882_300_000),
      authorId: ExternalId.make("U0PRIYA"),
      author: { _tag: "Member", memberId: ExternalId.make("U0PRIYA") },
      content: {
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "Refund", style: { bold: true } },
              { _tag: "Text", text: " approved" },
            ],
          },
        ],
      },
      threadRootId: ExternalId.make("1792882206.393000"),
    });
  });

  test("keeps channel names and permalinks for unimported result references", () => {
    const url =
      "https://example.slack.com/archives/CUNIMPORTED/p1720000000123456";
    expect(
      searchMatch({
        channel: { id: "CUNIMPORTED", name: "random" },
        ts: "1720000000.123456",
        text: "Message",
        permalink: url,
      })
    ).toMatchObject({ channelName: "random", url });
  });

  test("reads the actual thread root from a reply response without a permalink hint", () => {
    expect(
      searchMatch({
        channel: { id: "C1" },
        ts: "1720000001.123456",
        thread_ts: "1720000000.123456",
        text: "reply",
      })?.threadRootId
    ).toBe(ExternalId.make("1720000000.123456"));
  });

  test.each([
    {
      name: "app profile",
      fields: {},
      expectedName: "Helper",
      expectedIcon: "https://example.com/helper.png",
      expectedEmoji: null,
      expectedMember: null,
    },
    {
      name: "persona overrides",
      fields: {
        user: "U0BOT",
        username: "Claude",
        icons: { image_48: "https://example.com/claude.png", emoji: ":robot:" },
      },
      expectedName: "Claude",
      expectedIcon: "https://example.com/claude.png",
      expectedEmoji: ":robot:",
      expectedMember: ExternalId.make("U0BOT"),
    },
  ])("preserves $name author metadata", (fixture) => {
    const match = searchMatch({
      channel: { id: "C1" },
      ts: "1720000000.123456",
      text: "on it",
      subtype: "bot_message",
      bot_id: "B0HELPER",
      bot_profile: {
        id: "B0HELPER",
        app_id: "A0HELPER",
        name: "Helper",
        icons: { image_48: "https://example.com/helper.png" },
      },
      ...fixture.fields,
    });
    expect(match?.authorId).toBe(fixture.expectedMember);
    expect(match?.author).toEqual({
      _tag: "App",
      appId: ExternalId.make("A0HELPER"),
      botId: ExternalId.make("B0HELPER"),
      name: fixture.expectedName,
      iconUrl: fixture.expectedIcon,
      iconEmoji: fixture.expectedEmoji,
      memberId: fixture.expectedMember,
    });
  });

  test("preserves structured rich blocks when fallback text is empty", () => {
    const match = searchMatch({
      channel: { id: "C1" },
      ts: "1720000000.123456",
      text: "",
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "ordered",
              indent: 1,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    { type: "text", text: "Approved", style: { bold: true } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(match?.content).toEqual({
      blocks: [
        {
          _tag: "List",
          style: "ordered",
          indent: 1,
          items: [[{ _tag: "Text", text: "Approved", style: { bold: true } }]],
        },
      ],
    });
    expect(match?.author).toEqual({ _tag: "Unknown" });
    expect(match?.authorId).toBeNull();
  });

  test("retains mrkdwn fallback when unrelated message fields are malformed", () => {
    const match = searchMatch({
      channel: { id: "C1" },
      ts: "1720000000.123456",
      user: "U0PRIYA",
      text: "*Approved*",
      files: "malformed",
    });
    expect(match?.content).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: "Approved", style: { bold: true } }],
        },
      ],
    });
    expect(match?.authorId).toBe(ExternalId.make("U0PRIYA"));
    expect(match).not.toHaveProperty("author");
  });

  test("drops matches without a usable ts", () => {
    expect(
      searchMatch({ channel: { id: "C1" }, ts: "nope", text: "x" })
    ).toBeNull();
  });
});
