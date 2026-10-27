import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { cn } from "@avazal/ui/lib/utils";
import type { ForwardMessage } from "@/components/chat/composer/forward-composer-provider";
import {
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";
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
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={message !== null}
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-120")}
        showCloseButton={false}
      >
        <DialogTitle className={DIALOG_TITLE}>Forward message</DialogTitle>
        {message === null ? null : (
          <ForwardBody
            message={message}
            onClose={onClose}
            onForward={onForward}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
