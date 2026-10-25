import { expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { Conversation, Workspace } from "../src/chat";
import { SendMessageRequest } from "../src/chat-api";
import { ChatMessage } from "../src/chat-message";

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

test("a send request fills broadcast and files with defaults", () => {
  expect(
    Schema.decodeUnknownSync(SendMessageRequest)({
      content: { blocks: [] },
    })
  ).toEqual({ content: { blocks: [] }, broadcast: false, fileIds: [] });
});
