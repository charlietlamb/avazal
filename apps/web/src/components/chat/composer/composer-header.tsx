import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex h-9 shrink-0 items-center gap-2 border-border-subtle border-b pr-2 pl-3 text-xs [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-icon",
        className
      )}
      {...props}
    />
  );
}
