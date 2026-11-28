import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { TypingIndicator } from "@/components/chat/stream/typing-indicator";

export function ComposerTyping({
  conversationId,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}) {
  return (
    <TypingIndicator
      className="min-w-0 flex-1"
      conversationId={conversationId}
      threadRootId={threadRootId}
    />
  );
}
