import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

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
  const service = useServiceName();
  const confirm = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: onConfirm,
    onSuccess: onClose,
  });
  return (
    <DialogPanel
      description={description}
      onClose={onClose}
      pending={confirm.isPending}
      title={title}
      width="confirm"
    >
      {note === undefined ? null : <DialogFrame.Note>{note}</DialogFrame.Note>}
      {confirm.isError ? (
        <DialogFrame.Failure
          reason={failureReason(confirm.error, service)}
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
    </DialogPanel>
  );
}
