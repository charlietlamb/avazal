import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { type LinkTarget, useOpenLink } from "@/chat/connect/provider-links";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
        `inline-flex shrink-0 items-center gap-1 rounded-xs font-medium text-ink-muted text-xs outline-none hover:text-ink ${FOCUS_RING} [&_svg]:size-2.5 [&_svg]:text-ink-faint`,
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
