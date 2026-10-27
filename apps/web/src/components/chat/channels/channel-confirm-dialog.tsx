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
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/send-failure";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon } from "@/components/chat/chat-icons";
import {
  DIALOG_BUTTON,
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";

const DANGER_BUTTON = cn(
  DIALOG_BUTTON,
  "bg-action-danger hover:bg-action-danger/90"
);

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
  const run = () => {
    if (!confirm.isPending) {
      confirm.mutate();
    }
  };
  useShortcut("enter", { meta: true, onTrigger: run });
  const service = capabilities?.linkOut?.label ?? "The chat service";
  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <AlertDialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-100")}
        onOverlayClick={onClose}
      >
        <div className="flex flex-col gap-1">
          <AlertDialogTitle className={DIALOG_TITLE}>{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-ink-muted text-label">
            {description}
          </AlertDialogDescription>
        </div>
        {confirm.isError ? (
          <p className="flex items-center gap-2 text-destructive text-xs">
            <InfoIcon className="shrink-0" />
            {failureReason(confirm.error, service)}
          </p>
        ) : null}
        {note === undefined || confirm.isError ? null : (
          <p className="flex items-center gap-2 text-ink-subtle text-xs">
            <InfoIcon className="shrink-0" />
            {note}
          </p>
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
            className={destructive ? DANGER_BUTTON : DIALOG_BUTTON}
            disabled={confirm.isPending}
            onClick={run}
            size="mail"
            variant="brand"
          >
            {confirmLabel}
            <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
