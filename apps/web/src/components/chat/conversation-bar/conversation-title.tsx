import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { useConversationBarTabs } from "@/components/chat/conversation-bar/conversation-bar-tabs";

export function ConversationTitle({
  children,
  className,
  ...props
}: ComponentProps<"span">) {
  const tabs = useConversationBarTabs();
  return (
    <span
      className={cn(
        "mr-auto flex min-w-0 @max-xl/conversation-bar:flex-1 items-center gap-1.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-secondary",
        className
      )}
      {...props}
    >
      {children}
      {tabs?.switcher}
    </span>
  );
}
