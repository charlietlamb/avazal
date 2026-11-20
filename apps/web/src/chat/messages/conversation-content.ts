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

export const threadContent = (
  data: ChatData,
  conversation: Conversation,
  threadId: string,
  now: Date
): ThreadContent => ({
  loading: data.thread.loading,
  importing: data.threadImporting,
  failure: data.thread.failure ?? null,
  page:
    data.thread.data ??
    placeholderThread(conversation, now, ExternalId.make(threadId)),
});

export const authorsOf = (
  messages: readonly ChatMessage[]
): readonly ExternalId[] => [
  ...new Set(
    messages.flatMap((message) =>
      message.author._tag === "Member" ? [message.author.memberId] : []
    )
  ),
];
