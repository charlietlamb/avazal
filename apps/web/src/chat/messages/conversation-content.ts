import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ChatData } from "@/chat/data/chat-data";
import { placeholderThread } from "@/chat/view/placeholders";
import type {
  ConversationContent,
  ThreadContent,
} from "@/components/chat/conversation/conversation-screen";

export const conversationContent = (data: ChatData): ConversationContent => {
  const page = data.messages.data;
  return {
    backfilling: page?.backfilling ?? false,
    historyCut: page?.historyCut ?? false,
    hasOlder: page?.hasOlder ?? false,
    loading: page === null && data.messages.loading,
    failure: data.messages.failure ?? null,
    memberCount: data.detail?.memberCount ?? null,
    messages: page?.messages ?? [],
    older: data.older,
    readCursor: page?.readCursor ?? null,
  };
};

const cachedRoot = (data: ChatData, threadId: string) =>
  data.messages.data?.messages.find(({ id }) => id === threadId) ??
  data.threads.data?.threads.find(({ root }) => root.id === threadId)?.root ??
  null;

const rootOnly = (data: ChatData, threadId: string): ThreadPage | null => {
  const root = cachedRoot(data, threadId);
  return root === null
    ? null
    : { root, replies: [], members: data.messages.data?.members ?? [] };
};

const hasNewReplies = (
  data: ChatData,
  conversation: Conversation,
  threadId: string
) =>
  data.threads.data?.threads.some(
    ({ newReplies, root }) =>
      newReplies > 0 &&
      root.id === threadId &&
      root.conversationId === conversation.id
  ) ?? false;

export const threadContent = (
  data: ChatData,
  conversation: Conversation,
  threadId: string,
  now: Date
): ThreadContent => {
  const page = data.thread.data ?? rootOnly(data, threadId);
  const replyless = page !== null && (page.root.thread?.replyCount ?? 0) === 0;
  return {
    loading: data.thread.loading && !replyless,
    importing: data.threadImporting,
    failure: data.thread.failure ?? null,
    page:
      page ?? placeholderThread(conversation, now, ExternalId.make(threadId)),
    rootReady: page !== null,
    unread: hasNewReplies(data, conversation, threadId),
  };
};

export const authorsOf = (
  messages: readonly ChatMessage[]
): readonly ExternalId[] => [
  ...new Set(
    messages.flatMap((message) =>
      message.author._tag === "Member" ? [message.author.memberId] : []
    )
  ),
];
