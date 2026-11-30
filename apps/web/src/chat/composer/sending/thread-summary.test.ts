import { describe, expect, test } from "bun:test";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import { type OutboxEntry, pendingId } from "@/chat/composer/outbox/outbox";
import {
  withLandedReply,
  withPendingReplies,
  withPendingThreads,
} from "@/chat/composer/sending/thread-summary";
import { blankMessage } from "@/chat/messages/blank-message";
import { streamItems } from "@/chat/messages/stream-items";

const conversationId = ConversationId.make("chcv_summary");
const rootId = ExternalId.make("1762336800.000100");
const me = ExternalId.make("U0ME");
const them = ExternalId.make("U0THEM");
const at = new Date("2026-11-05T10:00:00Z");
const later = new Date("2026-11-05T10:01:00Z");

type Thread = ChatMessage["thread"];

const root = (thread: Thread = null): ChatMessage => ({
  ...blankMessage({
    conversationId,
    id: rootId,
    sentAt: at,
    author: { _tag: "Member", memberId: them },
    content: textSection("root"),
  }),
  thread,
});

const thread = (fields: Partial<NonNullable<Thread>> = {}): Thread => ({
  rootId,
  replyCount: 1,
  replyMemberIds: [them],
  latestReplyAt: at,
  broadcast: false,
  locked: false,
  following: true,
  rootPreview: null,
  replyApps: [],
  ...fields,
});

const reply = (id: string, fields: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id: pendingId(id),
  conversationId,
  workspaceId: ChatWorkspaceId.make("chws_summary"),
  threadRootId: rootId,
  broadcast: false,
  content: textSection(id),
  files: [],
  createdAt: later,
  status: { _tag: "Sending" },
  ...fields,
});

describe("withPendingReplies", () => {
  test("a first reply in flight gives the root a one-reply summary", () => {
    expect(withPendingReplies(root(), [reply("a")], me)).toEqual({
      rootId,
      replyCount: 1,
      replyMemberIds: [me],
      latestReplyAt: later,
      broadcast: false,
      locked: false,
      following: true,
      rootPreview: null,
      replyApps: [],
    });
  });

  test("replies in flight add to the synced count and faces once", () => {
    const summary = withPendingReplies(
      root(thread()),
      [reply("a"), reply("b"), reply("c", { threadRootId: null })],
      me
    );
    expect(summary?.replyCount).toBe(3);
    expect(summary?.replyMemberIds).toEqual([them, me]);
  });

  test("failed replies and replies the root already counts add nothing", () => {
    const synced = thread({ latestReplyAt: later });
    expect(
      withPendingReplies(
        root(synced),
        [reply("a"), reply("b", { status: { _tag: "Failed", reason: "x" } })],
        me
      )
    ).toBe(synced);
    expect(withPendingReplies(root(), [], me)).toBeNull();
  });
});

describe("withLandedReply", () => {
  const landed = blankMessage({
    conversationId,
    id: ExternalId.make("1762336860.000200"),
    sentAt: later,
    author: { _tag: "Member", memberId: me },
    content: textSection("a"),
  });

  test("a landed reply counts on its root until the sync does", () => {
    const page = { messages: [root()] } as unknown as MessagePage;
    const next = withLandedReply(page, rootId, landed);
    expect(next.messages[0]?.thread).toMatchObject({
      replyCount: 1,
      replyMemberIds: [me],
      latestReplyAt: later,
    });
    expect(withLandedReply(next, rootId, landed)).toBe(next);
  });

  test("an app reply keeps the face it posted with", () => {
    const persona = {
      appId: ExternalId.make("A0CAPY"),
      name: "kumiko",
      iconUrl: "https://example.com/kumiko.png",
      iconEmoji: null,
      memberId: ExternalId.make("U0CAPYBOT"),
    };
    const page = { messages: [root()] } as unknown as MessagePage;
    const next = withLandedReply(page, rootId, {
      ...landed,
      author: { _tag: "App", ...persona },
    });
    expect(next.messages[0]?.thread).toMatchObject({
      replyMemberIds: [persona.memberId],
      replyApps: [persona],
    });
  });

  test("a captain reply without a bot user is listed under its bot id", () => {
    const waguri = {
      appId: ExternalId.make("A0CAPY"),
      name: "waguri",
      iconUrl: "https://capy.ai/uploads/waguri.png",
      iconEmoji: null,
      memberId: null,
      botId: ExternalId.make("B0CAPY"),
    };
    const page = { messages: [root()] } as unknown as MessagePage;
    const next = withLandedReply(page, rootId, {
      ...landed,
      author: { _tag: "App", ...waguri },
    });
    expect(next.messages[0]?.thread).toMatchObject({
      replyMemberIds: [waguri.botId],
      replyApps: [waguri],
    });
  });

  test("a root missing from the page leaves the page alone", () => {
    const page = { messages: [] } as unknown as MessagePage;
    expect(withLandedReply(page, rootId, landed)).toBe(page);
  });
});

describe("withPendingThreads", () => {
  const next: ChatMessage = {
    ...root(),
    id: ExternalId.make("1762336800.000200"),
    sentAt: later,
    content: textSection("next"),
  };
  const grouping = (entries: readonly OutboxEntry[]) =>
    streamItems(
      withPendingThreads([root(), next], entries, me),
      null,
      me,
      later
    )
      .filter((item) => item.kind === "message")
      .map((item) => item.grouped);

  test("a reply in flight splits the next message from its root at once", () => {
    expect(grouping([])).toEqual([false, true]);
    expect(grouping([reply("first")])).toEqual([false, false]);
  });

  test("messages without pending replies keep their identity", () => {
    const messages = [root(), next];
    expect(withPendingThreads(messages, [], me)).toBe(messages);
    expect(withPendingThreads(messages, [reply("first")], me)[1]).toBe(next);
  });
});
