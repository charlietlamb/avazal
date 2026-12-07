import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelCount({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "shrink-0 font-medium text-ink-muted text-xs/4 tabular-nums",
        className
      )}
      {...props}
    />
  );
}
