import type { FollowedThread, ThreadsPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { OpenThread } from "@/chat/activity/open-thread";
import { laterPreview } from "@/chat/later/later-view";
import type { ChatView } from "@/chat/view/chat-view";

export interface ThreadRowModel {
  readonly at: Date;
  readonly conversation: Conversation | null;
  readonly key: string;
  readonly latest: ChatMessage;
  readonly newReplies: number;
  readonly target: ChatView;
  readonly thread: OpenThread;
  readonly title: string;
}

const rowOf = (
  thread: FollowedThread,
  conversations: ReadonlyMap<string, Conversation>
): ThreadRowModel => {
  const latest = thread.replies.at(-1) ?? thread.root;
  const open = {
    conversationId: thread.root.conversationId,
    threadId: thread.root.id,
  };
  return {
    at: thread.root.thread?.latestReplyAt ?? latest.sentAt,
    conversation: conversations.get(thread.root.conversationId) ?? null,
    key: `${thread.root.conversationId}:${thread.root.id}`,
    latest,
    newReplies: thread.newReplies,
    target: { kind: "conversation", ...open },
    thread: open,
    title: laterPreview(thread.root) || laterPreview(latest),
  };
};

export const threadRows = (page: ThreadsPage): readonly ThreadRowModel[] => {
  const conversations = new Map(
    page.conversations.map((entry) => [entry.id, entry] as const)
  );
  return page.threads.map((thread) => rowOf(thread, conversations));
};
