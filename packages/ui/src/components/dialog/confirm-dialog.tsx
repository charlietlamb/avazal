import { Button } from "@avazal/ui/components/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@avazal/ui/components/ui/alert-dialog";
import { ShortcutKeys } from "@avazal/ui/components/ui/shortcut-keys";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { closeOnDismiss } from "@avazal/ui/lib/dismiss";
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
  open,
  onClose,
  title,
  description,
  cancelLabel,
  confirmLabel = "Confirm",
  destructive,
  onConfirm,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);

  function handleConfirm() {
    setPending(true);
    return Promise.resolve()
      .then(onConfirm)
      .then(onClose, () => undefined)
      .finally(() => setPending(false));
  }

  useShortcut("enter", {
    meta: true,
    disabled: !open || pending,
    onTrigger: handleConfirm,
  });

  return (
    <AlertDialog onOpenChange={closeOnDismiss(onClose)} open={open}>
      <AlertDialogContent onOverlayClick={pending ? undefined : onClose}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:justify-stretch">
          {cancelLabel === undefined ? null : (
            <Button
              className="flex-1"
              disabled={pending}
              onClick={onClose}
              type="button"
              variant="outline"
            >
              {cancelLabel}
            </Button>
          )}
          <AlertDialogAction
            className={
              cancelLabel === undefined ? "w-full gap-1.5" : "flex-1 gap-1.5"
            }
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              handleConfirm();
            }}
            variant={destructive ? "destructive" : "default"}
          >
            {pending ? "Working…" : confirmLabel}
            {pending ? null : <ShortcutKeys meta shortcut="enter" />}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
