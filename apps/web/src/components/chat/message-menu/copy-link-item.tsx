import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { LinkIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

export function CopyLinkItem() {
  const { actions, state } = useMessage();
  return (
    <MessageMenuItem
      onSelect={() => actions?.api.copyLink(state.message)}
      shortcut="l"
    >
      <MessageMenuIcon>
        <LinkIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>Copy link</MessageMenuLabel>
      <DropdownMenuShortcut>L</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
