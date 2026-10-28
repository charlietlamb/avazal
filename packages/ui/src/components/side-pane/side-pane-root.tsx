import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidePaneRoot({ className, ...props }: ComponentProps<"aside">) {
  return (
    <aside
      className={cn("flex h-full min-h-0 w-full min-w-0 flex-col", className)}
      {...props}
    />
  );
}
