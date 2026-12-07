import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";

export function ScopeFooter({
  count,
  total,
  note,
  confirmLabel,
  disabled,
  pending,
  onLater,
  onConfirm,
}: {
  readonly count: number;
  readonly total: number;
  readonly note?: string;
  readonly confirmLabel: string;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly onLater: () => void;
  readonly onConfirm: () => void;
}) {
  return (
    <DialogFooter
      cancelLabel="Later"
      disabled={disabled}
      label={confirmLabel}
      onCancel={onLater}
      onConfirm={onConfirm}
      pending={pending}
      pendingLabel="Saving…"
    >
      {count} of {total}
      {note === undefined ? null : ` · ${note}`}
    </DialogFooter>
  );
}
