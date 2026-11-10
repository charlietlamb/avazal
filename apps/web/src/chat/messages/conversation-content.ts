import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ChatData } from "@/chat/data/chat-data";
import type { ConversationContent } from "@/components/chat/conversation/conversation-screen";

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

export const authorsOf = (
  messages: readonly ChatMessage[]
): readonly ExternalId[] => [
  ...new Set(
    messages.flatMap((message) =>
      message.author._tag === "Member" ? [message.author.memberId] : []
    )
  ),
];
