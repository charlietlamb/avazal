import type { SidebarRow } from "@avazal/schema/chat-api";
import { SidebarItem } from "@avazal/ui/components/sidebar-item";
import { RingSpinner } from "@/components/chat/ring-spinner";

export function ChannelRowCount({
  row,
  syncing,
  unread,
}: {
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
  return (
    <SidebarItem.Slot variant="count">
      {unread ? row.mentions || row.unread : null}
    </SidebarItem.Slot>
  );
}
