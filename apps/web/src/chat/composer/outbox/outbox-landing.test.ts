import { expect, test } from "bun:test";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import { QueryClient } from "@tanstack/react-query";
import {
  type OutboxEntry,
  pendingId,
  rowKey,
} from "@/chat/composer/outbox/outbox";
import { landEntry } from "@/chat/composer/outbox/outbox-landing";
import { chatKeys } from "@/chat/data/chat-keys";
import { messagesQuery } from "@/chat/data/chat-queries";
import { blankMessage } from "@/chat/messages/blank-message";

const workspaceId = ChatWorkspaceId.make("chws_land");
const conversationId = ConversationId.make("chcv_land");

const entry: OutboxEntry = {
  id: pendingId("landing"),
  conversationId,
  workspaceId,
  threadRootId: null,
  broadcast: false,
  content: textSection("hi"),
  files: [],
  createdAt: new Date("2026-11-05T10:00:00Z"),
  status: { _tag: "Unconfirmed" },
};

test("landing an entry adds its copy to the stream and keeps the row key", () => {
  const client = new QueryClient();
  const { queryKey } = messagesQuery(workspaceId, conversationId);
  client.setQueryData(queryKey, { messages: [] } as unknown as MessagePage);
  const copy = blankMessage({
    conversationId,
    id: ExternalId.make("1762336800.000100"),
    sentAt: new Date("2026-11-05T10:00:00Z"),
    author: { _tag: "Member", memberId: ExternalId.make("U1") },
    content: textSection("hi"),
  });
  landEntry(client, entry, copy);
  landEntry(client, entry, copy);
  expect(
    client.getQueryData<MessagePage>(queryKey)?.messages.map((m) => m.id)
  ).toEqual([copy.id]);
  expect(rowKey(copy.id)).toBe(entry.id);
});

test("landing a message makes a warm Sent list stale", () => {
  const client = new QueryClient();
  const sentKey = chatKeys.sent(workspaceId);
  const otherSentKey = chatKeys.sent(ChatWorkspaceId.make("chws_other"));
  client.setQueryData(sentKey, { messages: [] });
  client.setQueryData(otherSentKey, { messages: [] });
  const copy = blankMessage({
    conversationId,
    id: ExternalId.make("1762336800.000200"),
    sentAt: entry.createdAt,
    author: { _tag: "Member", memberId: ExternalId.make("U1") },
    content: entry.content,
  });

  landEntry(client, { ...entry, id: pendingId("sent-landing") }, copy);

  expect(client.getQueryState(sentKey)?.isInvalidated).toBe(true);
  expect(client.getQueryState(otherSentKey)?.isInvalidated).toBe(false);
});
