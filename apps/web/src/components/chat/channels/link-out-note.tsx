import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

export function LinkOutNote({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const { capabilities } = useChatDirectory();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 font-medium text-ink-muted text-xs [&_svg]:size-2.5 [&_svg]:text-ink-faint",
        className
      )}
    >
      {children}
      <ArrowOutIcon />
    </span>
  );
}
