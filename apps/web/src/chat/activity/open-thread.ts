import type {
  FollowedThread,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatData } from "@/chat/data/chat-data";
import type { ChatView } from "@/chat/view/chat-view";

export interface OpenThread {
  readonly conversationId: ConversationId;
  readonly threadId: ExternalId;
}

const isUnread = (thread: FollowedThread) => thread.newReplies > 0;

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
  const root = page?.threads.find(isUnread)?.root;
  return root === undefined
    ? null
    : { conversationId: root.conversationId, threadId: root.id };
};

const latestReplyAt = ({ root }: ThreadPage) =>
  root.thread?.latestReplyAt?.getTime() ?? root.sentAt.getTime();

/* Threads lists only unread ones. The open thread stays in its place once read,
   rebuilt from the pane's copy, so J / K keep their place. */
const unreadThreads = (
  page: ThreadsPage,
  open: OpenThread | null,
  opened: ThreadPage | null
): ThreadsPage => {
  const threads = page.threads.filter(
    (thread) => isUnread(thread) || thread.root.id === open?.threadId
  );
  if (
    opened === null ||
    opened.root.id !== open?.threadId ||
    threads.some((thread) => thread.root.id === opened.root.id)
  ) {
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
