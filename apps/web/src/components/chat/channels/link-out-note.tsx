import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

export function LinkOutNote({
  children,
  className,
  to = "workspace",
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly to?: LinkTarget;
}) {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <button
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-xs font-medium text-ink-muted text-xs outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-2.5 [&_svg]:text-ink-faint",
        className
      )}
      onClick={() => open(to)}
      type="button"
    >
      {children}
      <ArrowOutIcon />
    </button>
  );
}
