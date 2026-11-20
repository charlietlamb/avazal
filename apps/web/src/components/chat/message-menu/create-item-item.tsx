import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { CheckSquareIcon } from "@phosphor-icons/react";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";
import { useItemList } from "@/components/tasks/new-item/message-item-dialog";

export function CreateItemItem() {
  const { actions, state } = useMessage();
  if (useItemList(state.message) === null) {
    return null;
  }
  return (
    <MessageMenuItem
      onSelect={() => actions?.setOverlay("item", true)}
      shortcut="i"
    >
      <MessageMenuIcon>
        <CheckSquareIcon className="size-3.5" />
      </MessageMenuIcon>
      <MessageMenuLabel>Create item</MessageMenuLabel>
      <DropdownMenuShortcut>I</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
