import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useState } from "react";

export interface ConfirmDialogProps {
  cancelLabel?: string;
  confirmLabel?: string;
  description: string;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  open: boolean;
  title: string;
}

export function ConfirmDialog({
  cancelLabel,
  confirmLabel = "Confirm",
  description,
  destructive,
  onClose,
  onConfirm,
  open,
  title,
}: ConfirmDialogProps) {
  const [state, setState] = useState<{
    pending: boolean;
    error: string | null;
  }>({ pending: false, error: null });
  const confirm = () => {
    if (state.pending) {
      return;
    }
    setState({ pending: true, error: null });
    Promise.resolve()
      .then(onConfirm)
      .then(
        () => {
          setState({ pending: false, error: null });
          onClose();
        },
        (error: unknown) =>
          setState({
            pending: false,
            error: error instanceof Error ? error.message : "Please try again.",
          })
      );
  };
  return (
    <DialogFrame
      onClose={onClose}
      open={open}
      pending={state.pending}
      width="confirm"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>{title}</DialogFrame.Title>
          <DialogFrame.Description>{description}</DialogFrame.Description>
        </DialogFrame.Heading>
      </DialogFrame.Header>
      {state.error === null ? null : (
        <DialogFrame.Failure
          reason={state.error}
          title={`Couldn't ${confirmLabel.toLowerCase()}`}
        />
      )}
      <DialogFooter
        cancelLabel={cancelLabel}
        label={confirmLabel}
        onCancel={onClose}
        onConfirm={confirm}
        pending={state.pending}
        tone={destructive ? "destructive" : "brand"}
      />
    </DialogFrame>
  );
}
