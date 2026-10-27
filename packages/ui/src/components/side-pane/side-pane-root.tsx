import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidePaneRoot({ className, ...props }: ComponentProps<"aside">) {
  return (
    <aside
      className={cn(
        "flex w-95 shrink-0 flex-col shadow-pane max-lg:hidden",
        className
      )}
      {...props}
    />
  );
}
