import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";

export function QuotedToggle({
  className,
  shown,
  onToggle,
}: {
  readonly className?: string;
  readonly shown: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      aria-expanded={shown}
      aria-label={shown ? "Hide quoted text" : "Show quoted text"}
      className={cn(
        `flex h-5 cursor-pointer items-center rounded-item bg-alpha-4 px-1.5 text-xs leading-4 outline-none hover:bg-alpha-8 ${FOCUS_RING}`,
        shown
          ? "font-medium text-ink-muted"
          : "font-semibold text-ink-faint tracking-widest hover:text-ink-muted",
        className
      )}
      onClick={onToggle}
      type="button"
    >
      {shown ? "Hide quoted" : "···"}
    </button>
  );
}
