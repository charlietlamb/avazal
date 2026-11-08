import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { ForwardIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

export function ForwardItem() {
  const { actions } = useMessage();
  return (
    <MessageMenuItem
      onSelect={() => actions?.setOverlay("forward", true)}
      shortcut="f"
    >
      <MessageMenuIcon>
        <ForwardIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>Forward message</MessageMenuLabel>
      <DropdownMenuShortcut>F</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
