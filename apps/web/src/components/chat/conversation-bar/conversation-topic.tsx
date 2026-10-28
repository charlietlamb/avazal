import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ConversationTopic({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "@max-xl/conversation-bar:hidden min-w-0 flex-1 basis-0 truncate pl-1 text-ink-faint text-label",
        className
      )}
      {...props}
    />
  );
}
