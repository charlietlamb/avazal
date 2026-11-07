import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";

export function SendConfirmDialog({
  description,
  onClose,
  onConfirm,
  open,
}: {
  readonly description: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly open: boolean;
}) {
  return (
    <ConfirmDialog
      confirmLabel="Send anyway"
      description={description}
      onClose={onClose}
      onConfirm={onConfirm}
      open={open}
      title="This email might not arrive"
    />
  );
}
