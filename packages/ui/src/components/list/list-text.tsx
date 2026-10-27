import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListText({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 truncate text-ink-muted text-label leading-4.5",
        className
      )}
      {...props}
    />
  );
}
