import { expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { ChatRejected } from "../../src/chat/api/chat";
import { DndRequest } from "../../src/chat/api/people";
import { SendMessageRequest } from "../../src/chat/api/write";
import { Conversation, MemberStatus, Workspace } from "../../src/chat/chat";
import { Attachment, ChatMessage } from "../../src/chat/messages/message";
import { previewText } from "../../src/chat/messages/rich-text";

const capabilities = {
  presence: "poll-one",
  typing: "avazal-only",
  readState: "write+poll",
  threadReadState: "avazal-only",
  threads: "all-conversations",
  customEmoji: true,
  scheduleSend: true,
  pins: true,
  bookmarks: true,
  canvases: true,
  lists: true,
  huddles: true,
  linkOut: { label: "Slack" },
};

const workspace = {
  id: "chws_autumn",
  provider: "slack",
  externalId: "T0CB9435L4X",
  name: "Autumn",
  domain: "autumn",
  iconUrl: null,
  plan: "paid",
  status: "live",
  statusReason: null,
  capabilities,
  ownAppId: "A0CBL4DE4FM",
  historyDays: 90,
};

test("a workspace decodes and a foreign id prefix is refused", () => {
  const decode = Schema.decodeUnknownEither(Workspace);
  expect(Either.isRight(decode(workspace))).toBe(true);
  expect(Either.isLeft(decode({ ...workspace, id: "macc_autumn" }))).toBe(true);
  expect(Either.isLeft(decode({ ...workspace, provider: "discord" }))).toBe(
    true
  );
});

test("a conversation kind outside the closed set is refused", () => {
  const conversation = {
    id: "chcv_design",
    workspaceId: "chws_autumn",
    externalId: "C0DESIGN",
    kind: "channel",
    name: "design",
    topic: null,
    purpose: "Product, design reviews and the Northwind pilot",
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    latestMessageAt: "2026-10-24T09:41:00.000Z",
  };
  const decode = Schema.decodeUnknownEither(Conversation);
  expect(Either.isRight(decode(conversation))).toBe(true);
  expect(Either.isLeft(decode({ ...conversation, kind: "forum" }))).toBe(true);
});

test("an app message with Block Kit, a file and a thread round-trips", () => {
  const message = Schema.decodeUnknownSync(ChatMessage)({
    conversationId: "chcv_billing",
    id: "1792885327.955019",
    sentAt: "2026-10-24T10:41:00.000Z",
    author: {
      _tag: "App",
      appId: "A0AUTUMN",
      name: "Autumn Billing",
      iconUrl: null,
      iconEmoji: null,
      memberId: null,
    },
    kind: "app",
    system: null,
    content: {
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: "Refund request: Northwind Ltd" }],
        },
      ],
    },
    attachments: [
      {
        _tag: "ProviderBlocks",
        provider: "slack",
        payload: [{ type: "divider" }],
      },
    ],
    thread: {
      rootId: "1792885327.955019",
      replyCount: 2,
      replyMemberIds: ["U0PRIYA"],
      latestReplyAt: "2026-10-24T11:20:00.000Z",
      broadcast: false,
      locked: false,
      following: true,
      rootPreview: "Refund request: Northwind Ltd",
      replyApps: [],
    },
    editedAt: null,
    restricted: null,
    files: [
      {
        id: "F0NOTES",
        name: "call-notes.pdf",
        title: "Harbor PM call notes.pdf",
        mimeType: "application/pdf",
        fileType: "pdf",
        mode: "hosted",
        size: 219_136,
        imageSize: null,
        access: "ok",
        deletedAt: null,
      },
    ],
    reactions: [{ emoji: "eyes", count: 2, memberIds: ["U0MAYA", "U0TOM"] }],
    pinned: true,
    deletedAt: null,
  });
  const json = JSON.parse(
    JSON.stringify(Schema.encodeSync(ChatMessage)(message))
  );
  expect(Schema.decodeUnknownSync(ChatMessage)(json)).toEqual(message);
});

test("a share stored before reply counts existed still decodes", () => {
  const stored = {
    _tag: "MessageShare",
    conversationExternalId: "C0DESIGN",
    messageId: "1792310400.000100",
    preview: { authorName: "Maya Chen", text: "One plan per row" },
  };
  const decode = (value: unknown): unknown =>
    Schema.decodeUnknownSync(Attachment)(value);
  expect(decode(stored)).toEqual(stored);
  expect(
    decode({ ...stored, preview: { ...stored.preview, replyCount: 4 } })
  ).toEqual({ ...stored, preview: { ...stored.preview, replyCount: 4 } });
});

test("a preview is single-line, trimmed, capped and null when empty", () => {
  const section = (text: string) => ({
    blocks: [
      { _tag: "Section" as const, inlines: [{ _tag: "Text" as const, text }] },
    ],
  });
  expect(previewText(section("  Ship it\n\n  today  "))).toBe("Ship it today");
  expect(previewText(section("x".repeat(250)))).toBe("x".repeat(200));
  expect(previewText(section("   "))).toBe(null);
});

test("a send request fills broadcast and files with defaults", () => {
  expect(
    Schema.decodeUnknownSync(SendMessageRequest)({
      content: { blocks: [] },
    })
  ).toEqual({ content: { blocks: [] }, broadcast: false, fileIds: [] });
});

test("me updates encode dates as ISO strings and keep nulls", () => {
  const at = new Date("2026-11-04T09:30:00.000Z");
  expect(Schema.encodeSync(DndRequest)({ until: at })).toEqual({
    until: "2026-11-04T09:30:00.000Z",
  });
  expect(Schema.encodeSync(DndRequest)({ until: null })).toEqual({
    until: null,
  });
  expect(
    Schema.encodeSync(MemberStatus)({
      emoji: null,
      text: "Lunch",
      expiresAt: at,
    })
  ).toEqual({
    emoji: null,
    text: "Lunch",
    expiresAt: "2026-11-04T09:30:00.000Z",
  });
});

test("a rejection decodes with or without retryAfterSeconds", () => {
  const decode = Schema.decodeUnknownEither(ChatRejected);
  const old = decode({ _tag: "ChatRejected", reason: "Slack is busy" });
  expect(Either.isRight(old) && old.right.retryAfterSeconds).toBeUndefined();
  const limited = decode({
    _tag: "ChatRejected",
    reason: "Slack is busy. Try again in 3s",
    retryAfterSeconds: 3,
  });
  expect(Either.isRight(limited) && limited.right.retryAfterSeconds).toBe(3);
  expect(
    Either.isLeft(
      decode({ _tag: "ChatRejected", reason: "x", retryAfterSeconds: -1 })
    )
  ).toBe(true);
});
