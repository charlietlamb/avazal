import { KbdKeys } from "@avazal/ui/components/kbd";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { openNewMessage } from "@/chat/channels/new-message-dialog";
import { NewMessageDialog } from "@/components/chat/new-message/new-message-dialog";
import { ComposeIcon } from "@/components/icons/app-icons";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";
import { useShortcutCommand } from "@/keyboard/use-command-keys";

export function NewMessageNavRow() {
  useShortcutCommand("chat.newMessage", openNewMessage);
  const keys = useFirstKeysOf(["chat.newMessage"]);
  return (
    <>
      <SidebarItem>
        <SidebarItem.Button data-design="nav-compose" onClick={openNewMessage}>
          <SidebarItem.Icon>
            <ComposeIcon />
          </SidebarItem.Icon>
          <SidebarItem.Label>New message</SidebarItem.Label>
          <KbdKeys keys={keys} />
        </SidebarItem.Button>
      </SidebarItem>
      <NewMessageDialog />
    </>
  );
}
