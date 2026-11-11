import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import { placeholderThread } from "@/chat/view/placeholders";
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
          : {
              loading: data.thread.loading,
              importing: data.threadImporting,
              failure: data.thread.failure ?? null,
              page:
                data.thread.data ??
                placeholderThread(conversation, now, ExternalId.make(threadId)),
            }
      }
    />
  );
}
