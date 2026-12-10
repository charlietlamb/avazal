import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export const COMPOSER_TOOL_BASE = `flex size-6 shrink-0 items-center justify-center text-ink-muted outline-none transition-colors hover:text-ink focus-visible:text-ink active:text-ink aria-expanded:bg-alpha-8 aria-expanded:text-ink [&_svg]:size-4 ${FOCUS_RING_INSET}`;

export function ComposerTool({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        COMPOSER_TOOL_BASE,
        "rounded-sm hover:bg-alpha-4 active:bg-alpha-8",
        className
      )}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
      {...props}
    />
  );
}
