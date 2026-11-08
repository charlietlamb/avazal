import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerTool({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        `flex size-6 shrink-0 items-center justify-center rounded-sm text-ink-muted outline-none transition-colors hover:bg-alpha-4 hover:text-ink-muted ${FOCUS_RING} aria-expanded:bg-alpha-8 aria-expanded:text-ink-secondary [&_svg]:size-4`,
        className
      )}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
      {...props}
    />
  );
}
