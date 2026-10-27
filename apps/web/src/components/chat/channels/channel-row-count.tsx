import type { SidebarRow } from "@avazal/schema/chat-api";
import { RingSpinner } from "@/components/chat/ring-spinner";
import { SidebarSlot } from "@/components/mail/sidebar-slot";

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
      <SidebarSlot>
        <RingSpinner
          className="size-3! stroke-ink-faint"
          size={12}
          strokeWidth={1.8}
        />
        <span className="sr-only">Syncing</span>
      </SidebarSlot>
    );
  }
  if (row.conversation.shared === "pending") {
    return <SidebarSlot className="text-ink-subtle">Pending</SidebarSlot>;
  }
  return (
    <SidebarSlot>{unread ? row.mentions || row.unread : null}</SidebarSlot>
  );
}
