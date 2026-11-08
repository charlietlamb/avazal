import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { TrashIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

export function DeleteItem() {
  const { actions } = useMessage();
  return (
    <MessageMenuItem
      className="text-destructive data-highlighted:text-destructive"
      onSelect={() => actions?.setOverlay("delete", true)}
      shortcut="backspace"
    >
      <MessageMenuIcon className="text-destructive">
        <TrashIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>Delete message</MessageMenuLabel>
      <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
