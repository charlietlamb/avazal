import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { useLater } from "@/chat/later/use-later";
import { messageKeyOf } from "@/chat/messages/message-key";
import { SaveForLaterIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SaveItem() {
  const { state } = useMessage();
  const { workspaceId } = useChatDirectory();
  const later = useLater(workspaceId);
  const { message } = state;
  const saved = later.isSaved(message);
  return (
    <MessageMenuItem
      onSelect={() =>
        saved ? later.remove(messageKeyOf(message)) : later.save(message)
      }
      shortcut="s"
    >
      <MessageMenuIcon>
        <SaveForLaterIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>
        {saved ? "Remove from Later" : "Save for later"}
      </MessageMenuLabel>
      <DropdownMenuShortcut>S</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
