import type { FollowedThread, ThreadsPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { OpenThread } from "@/chat/activity/open-thread";
import { type DayGroup, groupByDay } from "@/chat/chat-time";
import type { ChatView } from "@/chat/view/chat-view";
import { placeholderActivity } from "@/chat/view/placeholders";

export interface ThreadRowModel {
  readonly at: Date;
  readonly conversation: Conversation | null;
  readonly key: string;
  readonly latest: ChatMessage;
  readonly newReplies: number;
  readonly preview: string;
  readonly replyCount: number;
  readonly target: ChatView;
  readonly thread: OpenThread;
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
    preview: shortcodeText(plainText(latest.content)),
    replyCount: thread.root.thread?.replyCount ?? thread.replies.length,
    target: { kind: "conversation", ...open },
    thread: open,
  };
};

export const threadDays = (
  page: ThreadsPage,
  now: Date,
  timeZone?: string
): readonly DayGroup<ThreadRowModel>[] => {
  const conversations = new Map(
    page.conversations.map((entry) => [entry.id, entry] as const)
  );
  return groupByDay(
    page.threads.map((thread) => rowOf(thread, conversations)),
    (row) => row.at,
    now,
    timeZone
  );
};

const THREAD_PLACEHOLDERS = 14;

export const placeholderThreads = (now: Date): ThreadsPage => {
  const { items, conversations } = placeholderActivity(
    now,
    THREAD_PLACEHOLDERS
  );
  return {
    threads: items.map(({ message }) => ({
      root: message,
      replies: [message],
      members: [],
      newReplies: 0,
    })),
    conversations,
    hasMore: false,
  };
};
