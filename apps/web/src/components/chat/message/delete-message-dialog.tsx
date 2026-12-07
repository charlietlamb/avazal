import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { MessageQuote } from "@/components/chat/message/message-quote";
import { useServiceLabel } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function DeleteMessageDialog({
  message,
  onClose,
  onDelete,
}: {
  readonly message: ChatMessage;
  readonly onClose: () => void;
  readonly onDelete: (message: ChatMessage) => void | Promise<void>;
}) {
  const label = useServiceLabel();
  const service = label ?? "The chat service";
  const remove = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async () => {
      await onDelete(message);
    },
    onSuccess: onClose,
  });
  return (
    <DialogPanel
      description={`It's removed for everyone${label === null ? "" : ` in ${label}`}. This can't be undone.`}
      onClose={onClose}
      pending={remove.isPending}
      title="Delete message?"
      width="confirm"
    >
      <MessageQuote className="bg-alpha-4" message={message} />
      {remove.isError ? (
        <DialogFrame.Failure
          reason={failureReason(remove.error, service)}
          title="Couldn't delete the message"
        />
      ) : null}
      <DialogFooter
        label="Delete"
        onCancel={onClose}
        onConfirm={() => remove.mutate()}
        pending={remove.isPending}
        pendingLabel="Deleting…"
        tone="destructive"
      />
    </DialogPanel>
  );
}
