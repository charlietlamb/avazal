import type { ChatMessage } from "@avazal/schema/chat-message";
import { conversationWithId } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  ForwardComposerProvider,
  type ForwardMessage,
} from "@/components/chat/composer/forward-composer-provider";
import { ForwardFooter } from "@/components/chat/forward/forward-footer";
import { ForwardNote } from "@/components/chat/forward/forward-note";
import { ForwardQuote } from "@/components/chat/forward/forward-quote";
import { ForwardTarget } from "@/components/chat/forward/forward-target";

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
      <ForwardTarget />
      <ForwardNote />
      <ForwardQuote />
      <ForwardFooter />
    </ForwardComposerProvider>
  );
}
