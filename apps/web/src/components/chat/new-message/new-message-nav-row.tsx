import { KbdKeys } from "@avazal/ui/components/kbd";
import { SidebarItem } from "@avazal/ui/components/sidebar-item";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { NewMessageDialog } from "@/components/chat/new-message/new-message-dialog";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import { ComposeIcon } from "@/components/mail/nav-icons";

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
