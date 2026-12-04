import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "flex h-13 shrink-0 items-center gap-2 pr-4 pl-6 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]",
        className
      )}
      {...props}
    />
  );
}
