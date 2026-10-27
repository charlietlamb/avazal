import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function ConversationTopic({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 basis-0 truncate pl-1 text-ink-faint text-label",
        className
      )}
    >
      {children}
    </span>
  );
}
