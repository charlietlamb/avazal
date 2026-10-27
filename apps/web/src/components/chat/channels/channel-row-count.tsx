import type { SidebarRow } from "@avazal/schema/chat-api";
import { SidebarSlot } from "@/components/mail/sidebar-slot";

export function ChannelRowCount({
  row,
  unread,
}: {
  readonly row: SidebarRow;
  readonly unread: boolean;
}) {
  if (row.conversation.shared === "pending") {
    return <SidebarSlot className="text-ink-subtle">Pending</SidebarSlot>;
  }
  return (
    <SidebarSlot>{unread ? row.mentions || row.unread : null}</SidebarSlot>
  );
}
