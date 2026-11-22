import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { UnreadBadge } from "@/components/chat/channels/unread-badge";

export function ChannelRowCount({
  attention,
  idle,
  row,
  syncing,
}: {
  readonly attention: number;
  readonly idle: ReactNode;
  readonly row: SidebarRow;
  readonly syncing: boolean;
}) {
  if (syncing) {
    return (
      <SidebarItem.Slot variant="count">
        <RingSpinner
          className="size-3! stroke-ink-faint"
          size={12}
          strokeWidth={1.8}
        />
        <span className="sr-only">Syncing</span>
      </SidebarItem.Slot>
    );
  }
  if (row.conversation.shared === "pending") {
    return (
      <SidebarItem.Slot className="text-ink-subtle" variant="count">
        Pending
      </SidebarItem.Slot>
    );
  }
  return (
    <SidebarItem.Slot
      className="grid justify-items-end *:col-start-1 *:row-start-1"
      variant="count"
    >
      <span className={cn(attention > 0 && "invisible")}>{idle}</span>
      <UnreadBadge count={attention} />
    </SidebarItem.Slot>
  );
}
