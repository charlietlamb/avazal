import { Button } from "@avazal/ui/components/buttons/button";
import { POPOVER_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";

export function ComposeSubjectAsk({
  onAdd,
  onDismiss,
  onSend,
}: {
  readonly onAdd: () => void;
  readonly onDismiss: () => void;
  readonly onSend: () => void;
}) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: focus leaving or Escape closes the question
    <div
      aria-label="Send without a subject?"
      className={cn(
        POPOVER_SURFACE,
        "absolute right-1.5 bottom-10.5 z-20 flex w-85 flex-col gap-3 p-3.5"
      )}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          onDismiss();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onDismiss();
        }
      }}
      role="dialog"
    >
      <p className="font-semibold text-ink text-label leading-4.5">
        Send without a subject?
      </p>
      <div className="flex items-center justify-end gap-2">
        <Button
          className="font-medium"
          onClick={onSend}
          size="mail-sm"
          variant="quiet"
        >
          Send anyway
        </Button>
        <Button autoFocus onClick={onAdd} size="mail-sm">
          Add subject
        </Button>
      </div>
    </div>
  );
}
