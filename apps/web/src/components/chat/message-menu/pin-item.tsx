import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { isChannel } from "@/chat/directory/chat-directory";
import { PinIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const pinLabel = (message: ChatMessage, channel: boolean) => {
  if (message.pinned) {
    return channel ? "Unpin from channel" : "Unpin from conversation";
  }
  return channel ? "Pin to channel" : "Pin to conversation";
};

export function PinItem() {
  const { actions, meta, state } = useMessage();
  const { capabilities } = useChatDirectory();
  const { message } = state;
  if (!capabilities?.pins) {
    return null;
  }
  return (
    <MessageMenuItem
      onSelect={() => actions?.api.pin(message, !message.pinned)}
      shortcut="p"
    >
      <MessageMenuIcon>
        <PinIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>
        {pinLabel(message, isChannel(meta.conversation))}
      </MessageMenuLabel>
      <DropdownMenuShortcut>P</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
