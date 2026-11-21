import type { ThreadsPage } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { OpenThread } from "@/chat/activity/open-thread";
import { threadDays } from "@/chat/messages/thread-rows";
import type { ChatView, ShownActivityTab } from "@/chat/view/chat-view";

export interface ActivityStop {
  readonly conversationId: ConversationId;
  readonly id: string;
  readonly view: Extract<ChatView, { kind: "activity" }>;
}

export const conversationStop = (
  tab: ShownActivityTab,
  conversationId: ConversationId
): ActivityStop => ({
  conversationId,
  id: conversationId,
  view: { kind: "activity", tab, conversationId },
});

export const threadStop = (thread: OpenThread): ActivityStop => ({
  conversationId: thread.conversationId,
  id: thread.threadId,
  view: { kind: "activity", tab: "threads", ...thread },
});

export const threadStops = (page: ThreadsPage, now: Date) =>
  threadDays(page, now).flatMap((day) =>
    day.items.map((row) => threadStop(row.thread))
  );
