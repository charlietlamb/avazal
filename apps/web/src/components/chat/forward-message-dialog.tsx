import type { ChatMessage } from "@avazal/schema/chat-message";
import type { ForwardMessage } from "@/components/chat/composer/forward-composer-provider";
import { ForwardBody } from "@/components/chat/forward/forward-body";

export function ForwardMessageDialog({
  message,
  onClose,
  onForward,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly onForward: ForwardMessage;
}) {
  return message === null ? null : (
    <ForwardBody message={message} onClose={onClose} onForward={onForward} />
  );
}
