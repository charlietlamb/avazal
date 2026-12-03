import { describe, expect, test } from "bun:test";
import type { StoredChatEvent } from "@avazal/schema/chat/chat";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Option } from "effect";
import { deliveredKey, parseHint, staleKeys } from "@/chat/data/chat-feed";
import { chatKeys } from "@/chat/data/chat-keys";

const workspaceId = ChatWorkspaceId.make("chws_a");
const conversationId = ConversationId.make("chcv_design");
const at = new Date("2026-10-25T10:00:00Z");

describe("chat feed", () => {
  test("parses a changed hint", () => {
    expect(
      parseHint('{"workspaceId":"chws_a","seq":7,"events":[],"arrived":[]}')
    ).toEqual(Option.some({ workspaceId, seq: 7, events: [], arrived: [] }));
    expect(Option.isNone(parseHint("resync"))).toBe(true);
  });

  test("maps events to the query keys they make stale, once each", () => {
    expect(
      staleKeys(workspaceId, [
        {
          seq: 1,
          conversationId,
          createdAt: at,
          event: {
            _tag: "message.upserted",
            conversationId,
            messageId: ExternalId.make("1.0"),
          },
        },
        {
          seq: 2,
          conversationId,
          createdAt: at,
          event: {
            _tag: "read.changed",
            conversationId,
            accountId: ChatAccountId.make("chac_a"),
          },
        },
      ])
    ).toEqual([
      ["chat", "chws_a", "messages", "chcv_design"],
      ["chat", "chws_a", "sidebar"],
      ["chat", "chws_a", "activity"],
      ["chat", "assistant"],
      ["chat", "chws_a", "sent"],
      ["chat", "chws_a", "threads"],
    ]);
  });

  test("a new message, a reaction or a reply refreshes the assistant views", () => {
    const stored = (event: StoredChatEvent["event"]) => ({
      seq: 1,
      conversationId,
      createdAt: at,
      event,
    });
    const messageId = ExternalId.make("1.0");
    for (const event of [
      { _tag: "message.upserted" as const, conversationId, messageId },
      { _tag: "message.deleted" as const, conversationId, messageId },
      { _tag: "reactions.changed" as const, conversationId, messageId },
      { _tag: "thread.changed" as const, conversationId, rootId: messageId },
    ]) {
      expect(staleKeys(workspaceId, [stored(event)])).toContainEqual([
        "chat",
        "assistant",
      ]);
    }
  });

  test("thread cursor changes and imported follow defaults refresh unread thread badges", () => {
    const rootId = ExternalId.make("1.0");
    const thread = staleKeys(workspaceId, [
      {
        seq: 1,
        conversationId,
        createdAt: at,
        event: { _tag: "thread.changed", conversationId, rootId },
      },
    ]);
    expect(thread).toContainEqual(chatKeys.sidebar(workspaceId));
    expect(thread).toContainEqual(chatKeys.threads(workspaceId));
    expect(thread).toContainEqual(
      chatKeys.replies(workspaceId, conversationId, rootId)
    );

    const imported = staleKeys(workspaceId, [
      {
        seq: 2,
        conversationId: null,
        createdAt: at,
        event: {
          _tag: "sidebar.changed",
          accountId: ChatAccountId.make("chac_a"),
        },
      },
    ]);
    expect(imported).toEqual([
      chatKeys.sidebar(workspaceId),
      chatKeys.threads(workspaceId),
      chatKeys.messages(workspaceId),
      chatKeys.replies(workspaceId),
    ]);
  });

  test("keeps messages fresh when the frame already carried the message", () => {
    const upserted = (messageId: string) => ({
      seq: 1,
      conversationId,
      createdAt: at,
      event: {
        _tag: "message.upserted" as const,
        conversationId,
        messageId: ExternalId.make(messageId),
      },
    });
    const delivered = new Set([
      deliveredKey(conversationId, ExternalId.make("1.0")),
    ]);
    expect(staleKeys(workspaceId, [upserted("1.0")], delivered)).toEqual([
      ["chat", "chws_a", "sidebar"],
      ["chat", "chws_a", "activity"],
      ["chat", "assistant"],
      ["chat", "chws_a", "sent"],
    ]);
    expect(
      staleKeys(workspaceId, [upserted("1.0"), upserted("2.0")], delivered)
    ).toEqual([
      ["chat", "chws_a", "sidebar"],
      ["chat", "chws_a", "activity"],
      ["chat", "assistant"],
      ["chat", "chws_a", "sent"],
      ["chat", "chws_a", "messages", "chcv_design"],
    ]);
  });

  test("message deletion and membership loss refresh Sent", () => {
    const messageId = ExternalId.make("1.0");
    const accountId = ChatAccountId.make("chac_a");
    for (const event of [
      { _tag: "message.deleted" as const, conversationId, messageId },
      { _tag: "membership.changed" as const, conversationId, accountId },
      { _tag: "conversation.removed" as const, conversationId },
    ]) {
      expect(
        staleKeys(workspaceId, [
          { seq: 1, conversationId, createdAt: at, event },
        ])
      ).toContainEqual(chatKeys.sent(workspaceId));
    }
  });

  test("a member change refreshes only its profile, a conversation change its roster", () => {
    const stored = (event: StoredChatEvent["event"]) => ({
      seq: 1,
      conversationId: null,
      createdAt: at,
      event,
    });
    const memberId = ExternalId.make("U0MAYA");
    expect(
      staleKeys(workspaceId, [stored({ _tag: "member.changed", memberId })])
    ).toEqual([chatKeys.profile(workspaceId, memberId)]);
    expect(
      staleKeys(workspaceId, [
        stored({ _tag: "conversation.changed", conversationId }),
      ])
    ).toContainEqual(chatKeys.conversationMembers(workspaceId, conversationId));
  });
});
