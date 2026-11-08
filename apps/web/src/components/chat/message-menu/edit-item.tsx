import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { PencilIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

export function EditItem() {
  const { actions } = useMessage();
  return (
    <MessageMenuItem onSelect={() => actions?.startEditing()} shortcut="e">
      <MessageMenuIcon>
        <PencilIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>Edit message</MessageMenuLabel>
      <DropdownMenuShortcut>E</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
