import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RailFrameButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "flex size-8 items-center justify-center rounded-control text-ink-faint outline-none transition-colors hover:text-ink-secondary",
        FOCUS_RING,
        className
      )}
      type="button"
      {...props}
    />
  );
}
