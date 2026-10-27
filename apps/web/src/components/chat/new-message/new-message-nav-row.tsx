import { KbdKeys } from "@avazal/ui/components/kbd";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { NewMessageDialog } from "@/components/chat/new-message/new-message-dialog";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import { ComposeIcon } from "@/components/mail/nav-icons";
import { SidebarActionItem } from "@/components/mail/sidebar-nav-item";

export function NewMessageNavRow() {
  useShortcut("c", { onTrigger: openNewMessage });
  return (
    <>
      <SidebarActionItem
        design="nav-compose"
        label="New message"
        marker={<ComposeIcon />}
        onClick={openNewMessage}
        trailing={<KbdKeys keys={["c"]} />}
      />
      <NewMessageDialog />
    </>
  );
}
