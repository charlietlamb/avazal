import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ConversationTitle({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-secondary",
        className
      )}
      {...props}
    />
  );
}
