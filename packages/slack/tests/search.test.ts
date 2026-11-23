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
        conversationId: ExternalId.make("C0CBZASTGE8"),
        fromMemberId: ExternalId.make("U0PRIYA"),
        after: new Date("2026-10-01T00:00:00Z"),
        before: new Date("2026-10-25T00:00:00Z"),
        has: "link",
      })
    ).toBe(
      "refund northwind in:<#C0CBZASTGE8> from:<@U0PRIYA> after:2026-09-30 before:2026-10-25 has:link"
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
        channel: { id: "C0CBZASTGE8" },
        ts: "1792882300.000200",
        user: "U0PRIYA",
        text: "*Refund* approved",
        permalink:
          "https://avazal.slack.com/archives/C0CBZASTGE8/p1792882300000200?thread_ts=1792882206.393000&cid=C0CBZASTGE8",
      })
    ).toEqual({
      channelName: null,
      url: "https://avazal.slack.com/archives/C0CBZASTGE8/p1792882300000200?thread_ts=1792882206.393000&cid=C0CBZASTGE8",
      conversationId: ExternalId.make("C0CBZASTGE8"),
      messageId: ExternalId.make("1792882300.000200"),
      sentAt: new Date(1_792_882_300_000),
      authorId: ExternalId.make("U0PRIYA"),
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

  test("drops matches without a usable ts", () => {
    expect(
      searchMatch({ channel: { id: "C1" }, ts: "nope", text: "x" })
    ).toBeNull();
  });
});
