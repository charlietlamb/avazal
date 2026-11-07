import { DropdownMenuShortcut } from "@avazal/ui/components/overlays/dropdown-menu";
import { messageKeyOf } from "@/chat/message-key";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SaveForLaterIcon } from "@/components/chat/chat-icons";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";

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
      shortcut="a"
    >
      <MessageMenuIcon>
        <SaveForLaterIcon />
      </MessageMenuIcon>
      <MessageMenuLabel>
        {saved ? "Remove from Later" : "Save for later"}
      </MessageMenuLabel>
      <DropdownMenuShortcut>A</DropdownMenuShortcut>
    </MessageMenuItem>
  );
}
