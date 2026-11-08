import { KbdKeys } from "@avazal/ui/components/kbd";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import { openNewMessage } from "@/chat/channels/new-message-dialog";
import { NewMessageDialog } from "@/components/chat/new-message/new-message-dialog";
import { ComposeIcon } from "@/components/icons/app-icons";

export function NewMessageNavRow() {
  useShortcut("c", { onTrigger: openNewMessage });
  return (
    <>
      <SidebarItem>
        <SidebarItem.Button data-design="nav-compose" onClick={openNewMessage}>
          <SidebarItem.Icon>
            <ComposeIcon />
          </SidebarItem.Icon>
          <SidebarItem.Label>New message</SidebarItem.Label>
          <KbdKeys keys={["c"]} />
        </SidebarItem.Button>
      </SidebarItem>
      <NewMessageDialog />
    </>
  );
}
