import type { ChatMessage } from "@avazal/schema/chat-message";
import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/send-failure";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { MessageQuote } from "@/components/chat/message-quote";

export function DeleteMessageDialog({
  message,
  onClose,
  onDelete,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly onDelete: (message: ChatMessage) => void | Promise<void>;
}) {
  const { capabilities } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? "The chat service";
  const remove = useMutation({
    mutationFn: async () => {
      if (message !== null) {
        await onDelete(message);
      }
    },
    onSuccess: onClose,
  });
  return (
    <ChatDialog
      description={`It's removed for everyone${capabilities?.linkOut ? ` in ${service}` : ""}. This can't be undone.`}
      onClose={onClose}
      open={message !== null}
      pending={remove.isPending}
      title="Delete message?"
      width="confirm"
    >
      {message === null ? null : (
        <MessageQuote className="bg-alpha-4" message={message} />
      )}
      {remove.isError ? (
        <DialogFrame.Failure
          reason={failureReason(remove.error, service)}
          title="Couldn't delete the message"
        />
      ) : null}
      <DialogFooter
        disabled={message === null}
        label="Delete"
        onCancel={onClose}
        onConfirm={() => remove.mutate()}
        pending={remove.isPending}
        pendingLabel="Deleting…"
        tone="destructive"
      />
    </ChatDialog>
  );
}
