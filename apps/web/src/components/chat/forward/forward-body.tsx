import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { conversationWithId } from "@/chat/directory/chat-directory";
import { ForwardComposerProvider } from "@/components/chat/composer/forward/forward-composer-provider";
import type { ForwardMessage } from "@/components/chat/composer/forward/use-forward-composer";
import { ForwardDialog } from "@/components/chat/forward/forward-dialog";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ForwardBody({
  message,
  onClose,
  onForward,
}: {
  readonly message: ChatMessage;
  readonly onClose: () => void;
  readonly onForward: ForwardMessage;
}) {
  const { conversations } = useChatDirectory();
  const conversation = conversationWithId(
    conversations,
    message.conversationId
  );
  if (conversation === undefined) {
    return null;
  }
  return (
    <ForwardComposerProvider
      conversation={conversation}
      message={message}
      onClose={onClose}
      onForward={onForward}
    >
      <ForwardDialog />
    </ForwardComposerProvider>
  );
}
