import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ForwardMessage } from "@/components/chat/composer/forward/use-forward-composer";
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
