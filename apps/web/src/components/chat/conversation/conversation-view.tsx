import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatData } from "@/chat/data/chat-data";
import {
  conversationContent,
  threadContent,
} from "@/chat/messages/conversation-content";
import { ConversationScreen } from "@/components/chat/conversation/conversation-screen";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ConversationView({
  conversation,
  data,
  threadId,
}: {
  readonly conversation: Conversation;
  readonly data: ChatData;
  readonly threadId: string | null;
}) {
  const { now } = useChatDirectory();
  return (
    <ConversationScreen
      content={conversationContent(data)}
      conversation={data.messages.data?.conversation ?? conversation}
      thread={
        threadId === null
          ? null
          : threadContent(data, conversation, threadId, now)
      }
    />
  );
}
