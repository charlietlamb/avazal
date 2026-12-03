import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { CaretGlyph } from "@/components/triggers/when/when-icons";

export function ComposeChip({
  caret = true,
  children,
  className,
  icon,
  ...props
}: ComponentProps<"button"> & {
  readonly caret?: boolean;
  readonly icon: ReactNode;
}) {
  return (
    <button
      className={cn(
        "flex h-6 min-w-0 shrink items-center gap-1.5 rounded-pill px-1.5 text-ink-secondary text-label leading-4.5 outline-none transition-colors hover:bg-alpha-4 aria-expanded:bg-selected data-popup-open:bg-selected [&_svg]:shrink-0",
        FOCUS_RING,
        className
      )}
      data-design="compose-chip"
      onMouseDown={(event) => event.preventDefault()}
      type="button"
      {...props}
    >
      {icon}
      <span className="min-w-0 truncate whitespace-nowrap">{children}</span>
      {caret ? <CaretGlyph className="text-icon" /> : null}
    </button>
  );
}
