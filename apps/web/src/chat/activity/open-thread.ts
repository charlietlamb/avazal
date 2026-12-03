import type {
  FollowedThread,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatData } from "@/chat/data/chat-data";

export interface OpenThread {
  readonly conversationId: ConversationId;
  readonly threadId: ExternalId;
}

const isUnread = (thread: FollowedThread) => thread.newReplies > 0;

const latestReplyAt = ({ root }: ThreadPage) =>
  root.thread?.latestReplyAt?.getTime() ?? root.sentAt.getTime();

/* Notifications lists only unread threads. The open thread stays in its place
   once read, rebuilt from the pane's copy, so J / K keep their place. */
export const unreadThreads = (
  page: ThreadsPage,
  open: OpenThread | null,
  opened: ThreadPage | null
): ThreadsPage => {
  const isOpen = ({ root }: ThreadPage) =>
    root.conversationId === open?.conversationId && root.id === open.threadId;
  const threads = page.threads.filter(
    (thread) => isUnread(thread) || isOpen(thread)
  );
  if (opened === null || !isOpen(opened) || threads.some(isOpen)) {
    return { ...page, threads };
  }
  const at = threads.findIndex(
    (thread) => latestReplyAt(thread) < latestReplyAt(opened)
  );
  const held = { ...opened, newReplies: 0 };
  return {
    ...page,
    threads: at === -1 ? [...threads, held] : threads.toSpliced(at, 0, held),
  };
};

export const listedThreads = (
  data: Pick<ChatData, "thread" | "threads">,
  open: OpenThread | null
): ThreadsPage | null =>
  data.threads.data && unreadThreads(data.threads.data, open, data.thread.data);
