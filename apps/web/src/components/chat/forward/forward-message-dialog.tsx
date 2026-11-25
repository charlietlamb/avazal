import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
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
  return (
    <DialogPresence value={message}>
      {(shown) => (
        <ForwardBody message={shown} onClose={onClose} onForward={onForward} />
      )}
    </DialogPresence>
  );
}
