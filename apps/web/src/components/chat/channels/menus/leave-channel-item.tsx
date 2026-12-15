import type { Conversation } from "@avazal/schema/chat/chat";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { LeaveIcon } from "@/components/chat/chat-icons";

export function LeaveChannelItem({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <ChannelMenuItem
      danger
      icon={<LeaveIcon />}
      label="Leave channel"
      onClick={() => openChannelDialog({ kind: "leave", conversation })}
    />
  );
}
