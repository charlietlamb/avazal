import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function HeaderBarNote({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 truncate pl-1.5 text-2xs text-ink-subtle leading-3.5",
        className
      )}
      {...props}
    />
  );
}
