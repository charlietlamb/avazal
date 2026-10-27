import type { ChatMessage } from "@avazal/schema/chat-message";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@avazal/ui/components/ui/alert-dialog";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MessageQuote } from "@/components/chat/message-quote";

export const DIALOG_SURFACE = "rounded-panel shadow-floating";
export const DIALOG_FRAME = `${DIALOG_SURFACE} gap-4 p-5`;
export const DIALOG_TITLE = "font-semibold text-ink text-title";
export const DIALOG_BUTTON = "h-7.5 px-3";

export function DeleteMessageDialog({
  message,
  onClose,
  onDelete,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly onDelete: (message: ChatMessage) => void;
}) {
  const { capabilities } = useChatDirectory();
  const confirm = () => {
    if (message !== null) {
      onDelete(message);
      onClose();
    }
  };
  useShortcut("enter", {
    meta: true,
    disabled: message === null,
    onTrigger: confirm,
  });
  const provider = capabilities?.linkOut?.label ?? null;
  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={message !== null}
    >
      <AlertDialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-100")}
        onOverlayClick={onClose}
      >
        <div className="flex flex-col gap-1">
          <AlertDialogTitle className={DIALOG_TITLE}>
            Delete message?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-ink-muted text-label">
            {provider === null
              ? "It's removed for everyone. This can't be undone."
              : `It's removed for everyone in ${provider}. This can't be undone.`}
          </AlertDialogDescription>
        </div>
        {message === null ? null : (
          <MessageQuote className="bg-alpha-4" message={message} />
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button
            className={DIALOG_BUTTON}
            onClick={onClose}
            size="mail"
            variant="line"
          >
            Cancel
          </Button>
          <Button
            className={cn(
              DIALOG_BUTTON,
              "bg-action-danger hover:bg-action-danger/90"
            )}
            onClick={confirm}
            size="mail"
            variant="brand"
          >
            Delete
            <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
