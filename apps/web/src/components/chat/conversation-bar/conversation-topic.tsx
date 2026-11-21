import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { useInPaneCard } from "@/panes/pane-context";

export function ConversationTopic({
  className,
  ...props
}: ComponentProps<"span">) {
  const inPane = useInPaneCard();
  return (
    <span
      className={cn(
        "min-w-0 flex-1 basis-0 truncate pl-1 text-ink-faint text-label",
        inPane
          ? "@max-4xl/conversation-bar:hidden"
          : "@max-xl/conversation-bar:hidden",
        className
      )}
      {...props}
    />
  );
}
