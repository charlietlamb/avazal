import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerHint({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 truncate text-ink-subtle text-xs",
        className
      )}
      {...props}
    />
  );
}
