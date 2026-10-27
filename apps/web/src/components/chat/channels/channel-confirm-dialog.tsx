import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/send-failure";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";

export function ChannelConfirmDialog({
  confirmLabel,
  description,
  destructive = true,
  note,
  onClose,
  onConfirm,
  title,
}: {
  readonly confirmLabel: string;
  readonly description: string;
  readonly destructive?: boolean;
  readonly note?: string;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<unknown>;
  readonly title: string;
}) {
  const { capabilities } = useChatDirectory();
  const confirm = useMutation({ mutationFn: onConfirm, onSuccess: onClose });
  return (
    <ChatDialog
      description={description}
      onClose={onClose}
      open
      pending={confirm.isPending}
      title={title}
      width="confirm"
    >
      {note === undefined ? null : <DialogFrame.Note>{note}</DialogFrame.Note>}
      {confirm.isError ? (
        <DialogFrame.Failure
          reason={failureReason(
            confirm.error,
            capabilities?.linkOut?.label ?? "The chat service"
          )}
          title={`Couldn't ${confirmLabel.toLowerCase()}`}
        />
      ) : null}
      <DialogFooter
        label={confirmLabel}
        onCancel={onClose}
        onConfirm={() => confirm.mutate()}
        pending={confirm.isPending}
        tone={destructive ? "destructive" : "brand"}
      />
    </ChatDialog>
  );
}
