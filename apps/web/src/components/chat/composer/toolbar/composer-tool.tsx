import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

import { keepFocus } from "@/components/chat/composer/agent/keep-focus";

const COMPOSER_TOOL_BASE = `flex size-6 shrink-0 items-center justify-center text-ink-muted outline-none transition-colors hover:text-ink focus-visible:text-ink active:text-ink aria-expanded:bg-alpha-8 aria-expanded:text-ink [&_svg]:size-4 ${FOCUS_RING_INSET}`;

const LOOK = {
  quiet: "rounded-sm hover:bg-alpha-4 active:bg-alpha-8",
  attach:
    "rounded-full bg-chip shadow-line hover:bg-alpha-8 active:bg-foreground/15",
} as const;

export function ComposerTool({
  className,
  variant = "quiet",
  ...props
}: ComponentProps<"button"> & { readonly variant?: keyof typeof LOOK }) {
  return (
    <button
      className={cn(COMPOSER_TOOL_BASE, LOOK[variant], className)}
      onMouseDown={keepFocus}
      type="button"
      {...props}
    />
  );
}
