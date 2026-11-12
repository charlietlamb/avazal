import type { ConversationId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ACTION_ROW } from "@/components/chat/details/action-row-class";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function LinkOutRow({
  blocked = null,
  children,
  conversationId,
  danger = false,
  icon,
}: {
  readonly blocked?: string | null;
  readonly children: ReactNode;
  readonly conversationId: ConversationId;
  readonly danger?: boolean;
  readonly icon: ReactNode;
}) {
  const { capabilities } = useChatDirectory();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <div
      className={cn(
        ACTION_ROW,
        danger ? "text-destructive" : "text-ink-body [&_svg]:text-icon"
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
      {blocked === null ? (
        <LinkOutLabel
          className="font-medium text-ink-muted text-xs [&_svg]:size-2.5 [&_svg]:text-ink-faint"
          prefix="Open in"
          to={conversationId}
        />
      ) : (
        <span className="shrink-0 text-ink-faint text-xs">{blocked}</span>
      )}
    </div>
  );
}
