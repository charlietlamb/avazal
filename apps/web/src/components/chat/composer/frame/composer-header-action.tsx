import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";

export function ComposerHeaderAction({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        `rounded-item px-1.5 py-1 font-medium text-ink-menu text-xs outline-none transition-colors hover:bg-alpha-4 hover:text-ink ${FOCUS_RING} disabled:pointer-events-none disabled:text-ink-subtle`,
        className
      )}
      onMouseDown={keepFocus}
      type="button"
      {...props}
    />
  );
}
