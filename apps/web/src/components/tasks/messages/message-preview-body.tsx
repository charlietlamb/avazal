import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { speakerOf } from "@/chat/directory/chat-directory";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { MessagePreviewCard } from "@/components/tasks/messages/message-preview-card";

export function MessagePreviewBody({
  conversation,
  message,
}: {
  readonly conversation: Conversation | undefined;
  readonly message: ChatMessage | undefined;
}) {
  const { members } = useChatDirectory();
  if (conversation === undefined) {
    return <MessageRef.Notice reason="private" size="compact" />;
  }
  if (message === undefined || message.deletedAt !== null) {
    return <MessageRef.Notice reason="deleted" size="compact" />;
  }
  return (
    <MessagePreviewCard content={message.content}>
      <MessageRef.Header
        conversation={conversation}
        openable={false}
        sentAt={message.sentAt}
        speaker={speakerOf(message.author, members)}
      />
    </MessagePreviewCard>
  );
}
