import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { Grant, GrantsQuery, ShareInput } from "./api";

const decodeShare = Schema.decodeUnknownEither(ShareInput);
const decodeQuery = Schema.decodeUnknownEither(GrantsQuery);
const decodeGrant = Schema.decodeUnknownEither(Grant);

const share = {
  ref: { _tag: "MailThread", id: "mthr_1" },
  to: { _tag: "Conversation", conversationId: "chcv_1" },
  level: "reply",
  card: true,
};

describe("ShareInput", () => {
  test("decodes a share to a person, a channel and the org", () => {
    for (const to of [
      { _tag: "Person", userId: "u_1" },
      { _tag: "Conversation", conversationId: "chcv_1" },
      { _tag: "Organization" },
    ]) {
      expect(Either.isRight(decodeShare({ ...share, to }))).toBe(true);
    }
  });

  test.each([
    [
      "a chat conversation, which isn't shareable",
      { ref: { _tag: "ChatConversation", id: "chcv_1" } },
    ],
    [
      "a ref whose id has another kind's prefix",
      { ref: { _tag: "MailThread", id: "cnt_1" } },
    ],
    ["an unknown level", { level: "owner" }],
    ["a person with no user id", { to: { _tag: "Person" } }],
    [
      "a channel with a non-conversation id",
      { to: { _tag: "Conversation", conversationId: "C0GENERAL" } },
    ],
    ["no card flag", { card: undefined }],
  ])("rejects %s", (_, override) => {
    expect(Either.isLeft(decodeShare({ ...share, ...override }))).toBe(true);
  });
});

describe("GrantsQuery", () => {
  test("decodes kind and id into a shareable ref", () => {
    expect(decodeQuery({ kind: "Contact", id: "cnt_1" })).toEqual(
      Either.right({ _tag: "Contact", id: "cnt_1" } as never)
    );
  });

  test.each([
    ["an unshareable kind", { kind: "ChatConversation", id: "chcv_1" }],
    ["an id from another kind", { kind: "CalendarEvent", id: "mthr_1" }],
    ["a missing id", { kind: "MailThread" }],
  ])("rejects %s", (_, query) => {
    expect(Either.isLeft(decodeQuery(query))).toBe(true);
  });
});

describe("Grant", () => {
  const grant = {
    id: "grt_1",
    ref: { _tag: "MailThread", id: "mthr_1" },
    to: {
      _tag: "Conversation",
      conversationId: "chcv_1",
      name: "support",
      kind: "channel",
      memberCount: 12,
    },
    level: "view",
    sharedBy: { userId: "u_1", name: "Priya Raman" },
    createdAt: "2026-11-29T17:00:00.000Z",
    card: null,
  };

  test("decodes a channel grant whose card hasn't posted yet", () => {
    expect(Either.isRight(decodeGrant(grant))).toBe(true);
  });

  test("rejects an id without the grant prefix", () => {
    expect(Either.isLeft(decodeGrant({ ...grant, id: "aev_1" }))).toBe(true);
  });
});
