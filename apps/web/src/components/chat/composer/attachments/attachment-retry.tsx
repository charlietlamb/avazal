import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";

export function AttachmentRetry({
  className,
  onRetry,
}: {
  readonly className: string;
  readonly onRetry: () => void;
}) {
  return (
    <button
      className={cn(
        `relative z-20 rounded-xs font-medium text-xs outline-none ${FOCUS_RING}`,
        className
      )}
      onClick={onRetry}
      onMouseDown={keepFocus}
      type="button"
    >
      Retry
    </button>
  );
}
