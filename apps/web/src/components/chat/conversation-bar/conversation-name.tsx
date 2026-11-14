import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { usePaneId } from "@/panes/pane-context";

export function ConversationName({
  className,
  ...props
}: ComponentProps<"span">) {
  const inPane = usePaneId() !== null;
  return (
    <span
      className={cn(
        "truncate font-semibold text-ink text-message tracking-control",
        className
      )}
      data-pane-title={inPane ? "" : undefined}
      {...props}
    />
  );
}
