import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerFrameChip({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "flex h-6 min-w-0 shrink items-center gap-1.5 rounded-item px-1.5 text-ink-secondary text-label leading-4.5 outline-none transition-colors hover:bg-alpha-4 aria-expanded:bg-selected data-popup-open:bg-selected [&_svg]:shrink-0",
        FOCUS_RING,
        className
      )}
      data-design="compose-chip"
      onMouseDown={(event) => event.preventDefault()}
      type="button"
      {...props}
    />
  );
}
