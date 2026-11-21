import type { ThreadsPage } from "@avazal/schema/chat/api/read";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatView } from "@/chat/view/chat-view";

export interface OpenThread {
  readonly conversationId: ConversationId;
  readonly threadId: ExternalId;
}

export const openThread = (
  view: ChatView,
  page: ThreadsPage | null | undefined
): OpenThread | null => {
  if (view.kind !== "activity" || view.tab !== "threads") {
    return null;
  }
  if (view.conversationId !== undefined && view.threadId !== undefined) {
    return { conversationId: view.conversationId, threadId: view.threadId };
  }
  const root = page?.threads.find((thread) => thread.newReplies > 0)?.root;
  return root === undefined
    ? null
    : { conversationId: root.conversationId, threadId: root.id };
};

/* Threads lists only unread ones; the open thread stays listed after it is read
   so J / K keep their place. */
export const unreadThreads = (
  page: ThreadsPage,
  open: OpenThread | null
): ThreadsPage => ({
  ...page,
  threads: page.threads.filter(
    (thread) => thread.newReplies > 0 || thread.root.id === open?.threadId
  ),
});
