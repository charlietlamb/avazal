import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { Badge } from "@avazal/ui/components/badge/badge";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { badgeCount } from "@/lib/badge-count";

export function ChannelRowCount({
  attention,
  row,
  syncing,
  unread,
}: {
  readonly attention: number;
  readonly row: SidebarRow;
  readonly syncing: boolean;
  readonly unread: boolean;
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
  if (attention > 0) {
    return (
      <SidebarItem.Slot variant="count">
        <Badge variant="count">{badgeCount(attention)}</Badge>
      </SidebarItem.Slot>
    );
  }
  return (
    <SidebarItem.Slot className="text-ink-muted" variant="count">
      {unread ? row.unread : null}
    </SidebarItem.Slot>
  );
}
