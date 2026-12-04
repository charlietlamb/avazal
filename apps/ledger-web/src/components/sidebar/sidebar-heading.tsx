import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarHeading({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "flex h-7 shrink-0 items-center px-2 font-medium text-ink-faint text-xs/4",
        className
      )}
      {...props}
    />
  );
}
