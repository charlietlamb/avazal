import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ConversationTitle({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "mr-auto flex min-w-0 @max-xl/conversation-bar:flex-1 items-center gap-1.5 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-ink-secondary",
        className
      )}
      {...props}
    />
  );
}
