import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ConversationTitle({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "@max-xl/conversation-bar:mr-auto flex min-w-0 @max-xl/conversation-bar:flex-1 items-center gap-1.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-secondary",
        className
      )}
      {...props}
    />
  );
}
