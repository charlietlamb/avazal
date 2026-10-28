import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidePaneLayout({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 max-lg:[&:has(>aside)>:not(aside)]:hidden",
        className
      )}
      {...props}
    />
  );
}
