import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidePaneBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto",
        className
      )}
      {...props}
    />
  );
}
