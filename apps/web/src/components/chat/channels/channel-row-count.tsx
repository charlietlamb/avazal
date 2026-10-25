import type { SidebarRow } from "@avazal/schema/chat-api";
import { cn } from "@avazal/ui/lib/utils";

export function ChannelRowCount({
  className,
  row,
  unread,
}: {
  readonly className: string;
  readonly row: SidebarRow;
  readonly unread: boolean;
}) {
  const pending = row.conversation.shared === "pending";
  return (
    <span
      className={cn(
        className,
        pending && "text-ink-subtle",
        unread || pending ? "visible" : "invisible"
      )}
    >
      {pending ? "Pending" : row.mentions || row.unread}
    </span>
  );
}
