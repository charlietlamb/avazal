import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { LinksShared } from "./links";

const slackEvent = {
  type: "link_shared",
  channel: "C0123ABCD",
  is_bot_user_member: true,
  user: "U0123ABCD",
  message_ts: "1700000000.000100",
  unfurl_id: "C0123ABCD.1700000000.000100.9f8e7d",
  source: "conversations_history",
  event_ts: "1700000001.000200",
  links: [
    { domain: "avazal.com", url: "https://avazal.com/o/lst_01" },
    { domain: "avazal.com", url: "https://avazal.com/o/tsk_02" },
  ],
};

describe("LinksShared", () => {
  test("decodes a link_shared event into camel case", () => {
    const decoded = Schema.decodeUnknownEither(LinksShared)(slackEvent);
    expect(Either.getOrThrow(decoded)).toEqual({
      channel: "C0123ABCD",
      user: "U0123ABCD",
      messageTs: "1700000000.000100",
      unfurlId: "C0123ABCD.1700000000.000100.9f8e7d",
      source: "conversations_history",
      links: slackEvent.links,
    });
  });

  test("needs no unfurl id or source", () => {
    const { unfurl_id: _id, source: _source, ...bare } = slackEvent;
    expect(Either.isRight(Schema.decodeUnknownEither(LinksShared)(bare))).toBe(
      true
    );
  });

  test("rejects an event without links", () => {
    const { links: _links, ...noLinks } = slackEvent;
    expect(
      Either.isLeft(Schema.decodeUnknownEither(LinksShared)(noLinks))
    ).toBe(true);
  });
});
