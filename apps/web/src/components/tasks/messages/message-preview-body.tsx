import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { speakerOf } from "@/chat/directory/chat-directory";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
    <MessageRef
      className="inset-ring-0 w-96 max-w-full bg-transparent"
      size="compact"
    >
      <MessageRef.Content>
        <MessageRef.Header
          conversation={conversation}
          openable={false}
          sentAt={message.sentAt}
          speaker={speakerOf(message.author, members)}
        />
        <MessageRef.Body>
          <RichTextView content={message.content} />
        </MessageRef.Body>
      </MessageRef.Content>
    </MessageRef>
  );
}
