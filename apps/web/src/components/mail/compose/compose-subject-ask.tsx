import { Button } from "@avazal/ui/components/buttons/button";
import { POPOVER_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { FocusEvent, KeyboardEvent } from "react";

export function ComposeSubjectAsk({
  onAdd,
  onDismiss,
  onSend,
}: {
  readonly onAdd: () => void;
  readonly onDismiss: () => void;
  readonly onSend: () => void;
}) {
  const dismissOnBlur = (event: FocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.closest("dialog")?.contains(event.relatedTarget)) {
      onDismiss();
    }
  };
  const dismissOnEscape = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onDismiss();
    }
  };
  return (
    <dialog
      aria-label="Send without a subject?"
      className={cn(
        POPOVER_SURFACE,
        "absolute inset-auto right-1.5 bottom-10.5 z-20 m-0 flex w-85 flex-col gap-3 p-3.5"
      )}
      open
    >
      <p className="font-semibold text-ink text-label leading-4.5">
        Send without a subject?
      </p>
      <div className="flex items-center justify-end gap-2">
        <Button
          className="font-medium"
          onBlur={dismissOnBlur}
          onClick={onSend}
          onKeyDown={dismissOnEscape}
          size="mail-sm"
          variant="quiet"
        >
          Send anyway
        </Button>
        <Button
          autoFocus
          onBlur={dismissOnBlur}
          onClick={onAdd}
          onKeyDown={dismissOnEscape}
          size="mail-sm"
        >
          Add subject
        </Button>
      </div>
    </dialog>
  );
}
