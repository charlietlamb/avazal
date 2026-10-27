import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListFootnoteText({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "min-w-0 flex-1 text-ink-faint text-xs leading-4",
        className
      )}
      {...props}
    />
  );
}
