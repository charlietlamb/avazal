import type { ConversationId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ConversationLane } from "@/components/chat/drafts/conversation-lane";

export const ROW_ACTION =
  "flex h-5.5 shrink-0 items-center rounded-item px-2 font-medium text-ink text-xs shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50";

export const ROW_ICON_ACTION =
  "flex size-5.5 shrink-0 items-center justify-center rounded-item text-ink-muted outline-none hover:bg-alpha-4 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50 [&_svg]:size-3.25";

export function SavedRow({
  actions,
  conversationId,
  overlay,
  text,
  time,
  timeIcon,
  timeWide = true,
}: {
  readonly actions?: ReactNode;
  readonly conversationId: ConversationId;
  readonly overlay?: ReactNode;
  readonly text: string;
  readonly time: string;
  readonly timeIcon?: ReactNode;
  readonly timeWide?: boolean;
}) {
  return (
    <div className="relative flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 has-[>a:focus-visible]:bg-alpha-4 has-[>a:hover]:bg-alpha-4">
      {overlay}
      <ConversationLane conversationId={conversationId} />
      <span className="min-w-0 flex-1 truncate text-ink-body text-label leading-4.5">
        {text}
      </span>
      <span
        className={cn(
          "flex shrink-0 items-center gap-1.5 text-ink-muted text-xs [&_svg]:text-ink-faint",
          timeWide ? "w-32.5" : "w-22.5 justify-end"
        )}
      >
        {timeIcon}
        {time}
      </span>
      {actions === undefined ? null : (
        <span className="relative flex w-42.5 shrink-0 items-center justify-end gap-1.5">
          {actions}
        </span>
      )}
    </div>
  );
}
