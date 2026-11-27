import { describe, expect, test } from "bun:test";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import type { ChatData, Slot } from "@/chat/data/chat-data";
import { blankMessage } from "@/chat/messages/blank-message";
import { threadContent } from "@/chat/messages/conversation-content";

const conversationId = ConversationId.make("chcv_team");
const conversation = { id: conversationId } as Conversation;
const now = new Date("2026-11-21T23:54:00Z");

const root = (replyCount: number | null): ChatMessage => ({
  ...blankMessage({
    conversationId,
    id: ExternalId.make("root"),
    sentAt: now,
    author: { _tag: "Member", memberId: ExternalId.make("U0ME") },
    content: textSection("idk lol was thinking the same"),
  }),
  thread:
    replyCount === null
      ? null
      : {
          rootId: ExternalId.make("root"),
          replyCount,
          replyMemberIds: [],
          latestReplyAt: null,
          broadcast: false,
          locked: false,
          following: false,
          rootPreview: null,
          replyApps: [],
        },
});

const slot = <T>(data: T | null, loading: boolean): Slot<T> => ({
  data,
  loading,
  missing: false,
});

const data = (message: ChatMessage | null) =>
  ({
    messages: slot(
      { messages: message === null ? [] : [message], members: [] },
      false
    ),
    thread: slot<ThreadPage>(null, true),
    threadImporting: false,
    threads: slot(null, false),
  }) as unknown as ChatData;

describe("threadContent", () => {
  test("a new thread on a cached message opens without loading", () => {
    for (const message of [root(null), root(0)]) {
      const content = threadContent(data(message), conversation, "root", now);
      expect(content.loading).toBe(false);
      expect(content.rootReady).toBe(true);
      expect(content.page.replies).toEqual([]);
    }
  });

  test("a cached root with replies waits for them", () => {
    const content = threadContent(data(root(2)), conversation, "root", now);
    expect(content.loading).toBe(true);
    expect(content.rootReady).toBe(true);
  });

  test("a followed thread with new replies opens unread", () => {
    const followed = (newReplies: number) =>
      ({
        ...data(root(2)),
        threads: slot({ threads: [{ root: root(2), newReplies }] }, false),
      }) as unknown as ChatData;
    expect(threadContent(followed(3), conversation, "root", now).unread).toBe(
      true
    );
    expect(threadContent(followed(0), conversation, "root", now).unread).toBe(
      false
    );
    expect(threadContent(followed(3), conversation, "other", now).unread).toBe(
      false
    );
    expect(threadContent(data(root(2)), conversation, "root", now).unread).toBe(
      false
    );
  });

  test("an uncached root keeps loading", () => {
    const content = threadContent(data(null), conversation, "root", now);
    expect(content.loading).toBe(true);
    expect(content.rootReady).toBe(false);
  });
});
