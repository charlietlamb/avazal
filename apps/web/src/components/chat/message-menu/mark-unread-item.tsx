import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { UnreadIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

export function MarkUnreadItem() {
  const { actions, state } = useMessage();
  return (
    <MessageMenuItem
      onSelect={() => actions?.api.markUnread(state.message)}
      shortcut="u"
    >
      <MessageMenuIcon>
        <UnreadIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>Mark unread</MessageMenuLabel>
      <DropdownMenuShortcut>U</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
